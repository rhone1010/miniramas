// app/api/admin/settings/route.ts
//
// The only write path the control panel has. Narrow kinds:
//   { kind: 'qa',   series, source_strictness, render_strictness, qa_enabled }
//   { kind: 'flag', owner_key, fulfilment }
//   { kind: 'print_upscale', scope, patch } / { kind: 'print_upscale_clear', scope }
//
// Everything else the panel shows is read-only by design. In particular
// there is no path here to prompt_versions — prompt text is not editable
// from a dashboard, deliberately.
//
// Every change is audited (lib/admin/audit.ts) when ADMIN_SECURITY_V2 is on: the audit row is written
// BEFORE the change and a change that cannot be audited is refused (503 audit_unavailable).

import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin/auth'
import { adminEnv, adminWritesAllowed } from '@/lib/admin/env'
import { securityV2Active } from '@/lib/admin/security-mode'
import { AuditUnavailableError, beginAudit, markAuditFailed, type AuditInput } from '@/lib/admin/audit'
import { supabaseAdmin } from '@/lib/supabase'
import { validatePatch, validateScope } from '@/lib/v1/print/upscale/settings'

export const runtime = 'nodejs'

const auditUnavailable = () => NextResponse.json({ error: 'audit_unavailable' }, { status: 503 })

/** Current values of the fields about to change, for the audit record. Skipped (null) when auditing is off. */
async function readBefore(table: string, column: string, value: string, columns: string): Promise<unknown> {
  if (!(await securityV2Active())) return null
  const { data, error } = await supabaseAdmin.from(table).select(columns).eq(column, value).maybeSingle()
  if (error) throw new AuditUnavailableError(error)
  return data ?? null
}

/** Audit first, then apply. A failed apply leaves a 'failed' row; an unwritable audit refuses the change. */
async function audited(
  audit: AuditInput,
  apply: () => PromiseLike<{ error: { message: string } | null }>,
  failLog: string,
): Promise<NextResponse> {
  let handle
  try {
    handle = await beginAudit(audit)
  } catch {
    return auditUnavailable()
  }
  const { error } = await apply()
  if (error) {
    console.error(failLog, error.message)
    await markAuditFailed(handle, audit, error.message)
    return NextResponse.json({ error: 'update_failed' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  // Preview and local development share the Production database, so a write from either
  // is a Production write. Refused unless this IS Production or the override is set.
  if (!adminWritesAllowed()) {
    return NextResponse.json({ error: 'writes_disabled', env: adminEnv() }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const kind = body.kind

  if (kind === 'qa') {
    const series = typeof body.series === 'string' ? body.series : null
    const src = Number(body.source_strictness)
    const rnd = Number(body.render_strictness)
    const on  = Boolean(body.qa_enabled)

    if (!series) return NextResponse.json({ error: 'missing_series' }, { status: 400 })
    if (!Number.isInteger(src) || src < 1 || src > 10)
      return NextResponse.json({ error: 'source_strictness_out_of_range' }, { status: 400 })
    if (!Number.isInteger(rnd) || rnd < 1 || rnd > 10)
      return NextResponse.json({ error: 'render_strictness_out_of_range' }, { status: 400 })

    let before: unknown
    try { before = await readBefore('qa_settings', 'series', series, 'source_strictness, render_strictness, qa_enabled') }
    catch { return auditUnavailable() }

    return audited(
      { action: 'settings.qa', target: series, before, after: { source_strictness: src, render_strictness: rnd, qa_enabled: on } },
      () => supabaseAdmin
        .from('qa_settings')
        .update({
          source_strictness: src,
          render_strictness: rnd,
          qa_enabled: on,
          updated_at: new Date().toISOString(),
          updated_by: 'control-panel',
        })
        .eq('series', series),
      '[admin/settings] qa update failed',
    )
  }

  if (kind === 'flag') {
    const owner = typeof body.owner_key === 'string' ? body.owner_key : null
    const on = Boolean(body.fulfilment)
    if (!owner) return NextResponse.json({ error: 'missing_owner_key' }, { status: 400 })

    let before: unknown
    try { before = await readBefore('account_flags', 'owner_key', owner, 'fulfilment') }
    catch { return auditUnavailable() }

    return audited(
      { action: 'settings.flag', target: owner, before, after: { fulfilment: on } },
      () => supabaseAdmin
        .from('account_flags')
        .upsert({ owner_key: owner, fulfilment: on, updated_at: new Date().toISOString() },
                { onConflict: 'owner_key' }),
      '[admin/settings] flag update failed',
    )
  }

  /* Print upscale configuration (migration 046): a complete 'global' row plus optional 'family:<finish>'
     and 'sku:<SKU>' overrides. Validated strictly; unknown keys are refused, never ignored. Provider API
     keys are environment variables and cannot be set here. Every change is kept by the history trigger. */
  if (kind === 'print_upscale') {
    const scope = body.scope
    if (!validateScope(scope)) return NextResponse.json({ error: 'invalid_scope' }, { status: 400 })
    const checked = validatePatch(body.patch, scope)
    if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })

    const { data: current, error: readErr } = await supabaseAdmin
      .from('print_upscale_settings').select('*').eq('scope', scope).maybeSingle()
    if (readErr) {
      console.error('[admin/settings] upscale read failed', readErr.message)
      return NextResponse.json({ error: 'update_failed' }, { status: 500 })
    }
    if (!current && scope === 'global') return NextResponse.json({ error: 'global_row_missing' }, { status: 409 })

    const version = (current?.version ?? 0) + 1
    return audited(
      { action: 'settings.print_upscale', target: scope, before: (await securityV2Active()) ? (current ?? null) : null, after: { scope, ...checked.value, version } },
      () => supabaseAdmin
        .from('print_upscale_settings')
        .upsert({ scope, ...checked.value, version, updated_at: new Date().toISOString(), updated_by: 'control-panel' },
                { onConflict: 'scope' }),
      '[admin/settings] upscale update failed',
    )
  }

  if (kind === 'print_upscale_clear') {
    const scope = body.scope
    if (!validateScope(scope) || scope === 'global') return NextResponse.json({ error: 'invalid_scope' }, { status: 400 })

    let before: unknown
    try { before = await readBefore('print_upscale_settings', 'scope', scope, '*') }
    catch { return auditUnavailable() }

    return audited(
      { action: 'settings.print_upscale_clear', target: scope, before, after: null },
      () => supabaseAdmin.from('print_upscale_settings').delete().eq('scope', scope),
      '[admin/settings] upscale clear failed',
    )
  }

  return NextResponse.json({ error: 'unknown_kind' }, { status: 400 })
}
