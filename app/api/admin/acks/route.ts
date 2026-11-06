// app/api/admin/acks/route.ts
//
// Acknowledge (or restore) an incident in "Needs attention". Writes ONE small note in admin_incident_acks (migration 070):
// it never touches an order, purchase, payment, generation or fulfilment record. Same guards as /api/admin/settings:
// Admin session required, Production-only writes, and the audit row is written BEFORE the change (a change that cannot be
// audited is refused when ADMIN_SECURITY_V2 is on).
//
//   { action: 'ack',    key, reason: 'test'|'resolved'|'known', note?, status }
//   { action: 'revoke', key }

import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin/auth'
import { adminEnv, adminWritesAllowed } from '@/lib/admin/env'
import { AuditUnavailableError, beginAudit, markAuditFailed, type AuditInput } from '@/lib/admin/audit'
import { getAdminSession } from '@/lib/admin/auth'
import { isIncidentKey } from '@/lib/admin/ack-key'
import { supabaseAdmin } from '@/lib/supabase'

export const runtime = 'nodejs'

const REASONS = new Set(['test', 'resolved', 'known'])

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (!adminWritesAllowed()) return NextResponse.json({ error: 'writes_disabled', env: adminEnv() }, { status: 403 })

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }) }

  const key = typeof body.key === 'string' ? body.key : ''
  if (!isIncidentKey(key)) return NextResponse.json({ error: 'invalid_key' }, { status: 400 })

  let audit: AuditInput
  let apply: () => PromiseLike<{ error: { message: string; code?: string } | null }>

  if (body.action === 'ack') {
    const reason = typeof body.reason === 'string' ? body.reason : ''
    if (!REASONS.has(reason)) return NextResponse.json({ error: 'invalid_reason' }, { status: 400 })
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : ''
    const status = typeof body.status === 'string' ? body.status.trim() : ''
    if (!status || status.length > 160) return NextResponse.json({ error: 'invalid_status' }, { status: 400 })
    // A note is required for anything but a plain test, so the reason can be understood later.
    if (reason !== 'test' && note.length < 3) return NextResponse.json({ error: 'note_required' }, { status: 400 })

    audit = { action: 'incident.ack', target: key, before: null, after: { reason, status, note: note || null } }
    const session = await getAdminSession().catch(() => null)
    apply = () => supabaseAdmin.from('admin_incident_acks').insert({
      incident_key: key, reason, note: note || null, status_at_ack: status, env: adminEnv(), session_id: session?.id ?? null,
    })
  } else if (body.action === 'revoke') {
    audit = { action: 'incident.unack', target: key, before: null, after: null }
    apply = () => supabaseAdmin.from('admin_incident_acks').update({ revoked_at: new Date().toISOString() })
      .eq('incident_key', key).is('revoked_at', null)
  } else {
    return NextResponse.json({ error: 'invalid_action' }, { status: 400 })
  }

  let handle
  try { handle = await beginAudit(audit) } catch (e) {
    if (e instanceof AuditUnavailableError) return NextResponse.json({ error: 'audit_unavailable' }, { status: 503 })
    throw e
  }
  const { error } = await apply()
  if (error) {
    // 23505 = already acknowledged (the partial unique index): not a failure the operator needs to see as one.
    if (error.code === '23505') return NextResponse.json({ ok: true, already: true })
    const notInstalled = error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message)
    console.error('[admin/acks] failed:', error.message)
    await markAuditFailed(handle, audit, error.message)
    return NextResponse.json({ error: notInstalled ? 'not_installed' : 'update_failed' }, { status: notInstalled ? 409 : 500 })
  }
  return NextResponse.json({ ok: true })
}
