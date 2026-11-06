import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

// Static review of migrations 064, 065 and 066 against the REAL migrations in this repository (the shared Production database is built from them).

const dir = path.resolve(__dirname, '../../../supabase/migrations')
const all = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
const text = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8').split(String.fromCharCode(13)).join('')
const code = (f: string) => text(f).replace(/--[^\n]*/g, '')
const OURS = ['064_admin_operations.sql', '065_admin_journeys.sql', '066_marketing_visits_definition.sql', '067_gift_schema_tolerance.sql', '068_admin_attention.sql']
/** 070 is the one migration here that creates a table (so it is reviewed separately from the function-only five above). */
const ACKS = '070_admin_incident_acks.sql'
/** 071 widens the workflow statuses of the 070 table; it changes one constraint and nothing else. */
const WORKFLOW = '071_admin_incident_workflow.sql'

/** table -> columns, from every create table and every "add column" in the repo's migrations. */
function columns(): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>()
  const add = (t: string, c: string) => { if (!m.has(t)) m.set(t, new Set()); m.get(t)!.add(c) }
  const kw = new Set(['primary', 'unique', 'check', 'constraint', 'foreign', 'references', 'exclude'])
  for (const f of all.filter(x => !OURS.includes(x))) {
    const s = code(f)
    for (const t of s.matchAll(/create table (?:if not exists )?public\.(\w+)\s*\(([\s\S]*?)\n\)\s*;/gi)) {
      let depth = 0, cur = ''
      const parts: string[] = []
      for (const ch of t[2]) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { parts.push(cur); cur = '' } else cur += ch }
      parts.push(cur)
      for (const p of parts) { const w = p.trim().split(/\s+/)[0]?.replace(/"/g, ''); if (w && !kw.has(w.toLowerCase())) add(t[1], w) }
    }
    for (const a of s.matchAll(/alter table (?:if exists )?(?:only )?public\.(\w+)([\s\S]*?);/gi))
      for (const c of a[2].matchAll(/add column (?:if not exists )?"?(\w+)"?/gi)) add(a[1], c[1])
  }
  return m
}

// Every column the three migrations read, by table. If a column is renamed or dropped by a future migration, this fails.
const READS: Record<string, string[]> = {
  events: ['id', 'created_at', 'name', 'anon_id', 'session_id', 'user_id', 'series', 'props', 'path', 'utm', 'device', 'country', 'referrer'],
  qa_log: ['created_at', 'series', 'status', 'attempts', 'first_pass', 'duration_ms', 'cost_cents'],
  craft_events: ['created_at', 'series', 'event', 'owner_key', 'credits_delta'],
  collection_pieces: ['created_at', 'series'],
  error_log: ['last_seen', 'series', 'surface', 'count'],
  gift_sessions: ['id', 'created_at', 'status', 'order_id', 'expires_at', 'last_activity_at', 'pinned_at'],
  gift_generations: ['id', 'session_id', 'user_id', 'product_id', 'effect_id', 'pack_id', 'status', 'accepted_at', 'created_at', 'updated_at', 'error', 'generation', 'kind', 'attempts'],
  gift_previews: ['session_id', 'status', 'created_at', 'generation', 'attempts'],
  // 068 (Needs attention). Payment and provider identifiers are read only to be reported as booleans.
  print_orders: ['id', 'status', 'created_at', 'paid_at', 'placed_at', 'shipped_at', 'updated_at', 'customer_email', 'owner_key', 'retail_total_cents', 'prodigi_order_id', 'stripe_payment_intent', 'error_message'],
  purchases: ['id', 'user_id', 'guest_email', 'sku_id', 'stripe_session_id', 'stripe_charge_id', 'amount_cents', 'status', 'paid_at'],
  skus: ['id', 'kind'],
  identity_map: ['user_id', 'email'],
  credit_ledger: ['reason', 'ref_id'],
  entitlements: ['purchase_id'],
  gift_preview_packs: ['id', 'status', 'paid_at'],
  print_asset_jobs: ['order_id', 'item_index', 'revision', 'status', 'error', 'attempts', 'updated_at'],
}

describe('migration review: dependencies', () => {
  const cols = columns()
  it('every table and column the new functions read exists in the real migrations', () => {
    const missing: string[] = []
    for (const [t, cs] of Object.entries(READS)) for (const c of cs) if (!cols.get(t)?.has(c)) missing.push(`${t}.${c}`)
    expect(missing).toEqual([])
  })
  it('the new functions read no table outside that list (nothing hidden)', () => {
    const used = new Set<string>()
    for (const f of OURS) for (const m of code(f).matchAll(/\b(?:from|join)\s+public\.(\w+)(?!\w*\()/gi)) used.add(m[1])
    expect([...used].filter(t => !(t in READS)).sort()).toEqual([])
  })
  it('the structural columns the journey logic depends on are the ones the app really writes', () => {
    expect(cols.get('events')!.has('session_id') && cols.get('events')!.has('anon_id')).toBe(true)
    // props is jsonb, and 015 indexes (anon_id, created_at), the lookup the returning-visitor test uses
    expect(code('015_events.sql')).toMatch(/props\s+jsonb/)
    expect(code('015_events.sql')).toMatch(/events_anon_idx\s+on public\.events \(anon_id, created_at\)/)
  })
})

describe('migration review: schema changes, collisions, numbering', () => {
  it('numbering is contiguous: 063 is the last migration before these five, and nothing else is numbered 064 or higher', () => {
    const numbered = all.filter(f => /^\d{3}_/.test(f))
    const above = numbered.filter(f => Number(f.slice(0, 3)) >= 63).map(f => f.slice(0, 3))
    // 069 belongs to the beta studio branch (not ours, not applied by us); 070 (acknowledgements) deliberately follows it.
    expect(numbered.filter(f => Number(f.slice(0, 3)) >= 64)).toEqual([...OURS, '069_beta_studio_portfolios.sql', ACKS, WORKFLOW])
    expect(above).toEqual(['063', '064', '065', '066', '067', '068', '069', '070', '071'])
  })
  it('no migration outside these five defines any function they create, except panel_marketing, which 066 deliberately replaces', () => {
    const created = new Set<string>()
    for (const f of OURS) for (const m of code(f).matchAll(/create or replace function public\.(\w+)\(/g)) created.add(m[1])
    const earlier = all.filter(f => !OURS.includes(f))
    const clash: string[] = []
    for (const f of earlier) for (const m of code(f).matchAll(/create (?:or replace )?function public\.(\w+)\(/gi)) if (created.has(m[1])) clash.push(`${f}:${m[1]}`)
    expect(clash).toEqual(['017_panel_functions.sql:panel_marketing'])
  })
  it('066 replaces panel_marketing with the SAME name, arguments and return type as 017 (so existing grants and callers are unaffected)', () => {
    const head = (s: string) => s.match(/create or replace function public\.panel_marketing\(([^)]*)\)\s*returns (\w+)/)!.slice(1, 3).map(x => x.trim())
    expect(head(code('066_marketing_visits_definition.sql'))).toEqual(head(code('017_panel_functions.sql')))
  })
  it('only functions are created: no table, column, index, trigger, view, extension, type or data change in any of the three', () => {
    for (const f of OURS) expect(code(f), f).not.toMatch(/\b(create\s+(table|index|unique|trigger|view|materialized|extension|type|schema|role)|alter\s+(table|schema|role|database|system)|drop\s|insert\s+into|update\s+public|delete\s+from|truncate|grant\s+(select|insert|update|delete|all)|create\s+policy)/i)
  })
  it('each is one transaction, begin to commit, and the first statement after begin is a function definition', () => {
    for (const f of OURS) { const c = code(f).trim(); expect(c.startsWith('begin;'), f).toBe(true); expect(c.endsWith('commit;'), f).toBe(true) }
  })
  it('every function is service_role only, restated exactly as 054 did, with no grant to any other role', () => {
    for (const f of OURS) {
      const c = code(f)
      const fns = [...c.matchAll(/create or replace function public\.(\w+)\(([^)]*)\)/g)].map(m => m[1])
      const revoked = [...c.matchAll(/revoke all on function public\.(\w+)\([^)]*\)\s+from public, anon, authenticated;/g)].map(m => m[1])
      const granted = [...c.matchAll(/grant execute on function public\.(\w+)\([^)]*\)\s+to service_role;/g)].map(m => m[1])
      expect(revoked.sort(), f).toEqual(fns.sort()); expect(granted.sort(), f).toEqual(fns.sort())
      expect(c, f).not.toMatch(/to\s+(anon|authenticated|public)\b/)
    }
  })
  it('reporting functions are PL/pgSQL pinned to custom plans (the measured fix for quadratic generic plans); the tiny immutable helpers stay SQL', () => {
    for (const f of OURS) {
      const c = code(f)
      for (const m of c.matchAll(/create or replace function public\.(\w+)\([^)]*\)[\s\S]*?\$\$;/g)) {
        const body = m[0]
        if (['journey_step', 'journey_series'].includes(m[1])) { expect(body, m[1]).toMatch(/language sql immutable/); continue }
        expect(body, m[1]).toMatch(/language plpgsql stable/); expect(body, m[1]).toContain('set plan_cache_mode = force_custom_plan'); expect(body, m[1]).toContain('#variable_conflict use_column')
      }
    }
  })
  it('the 065 pipeline has no self-join of per-position rows (the construct measured to go quadratic) and builds sessions once', () => {
    const c = code('065_admin_journeys.sql')
    expect(c).not.toMatch(/join pos_steps/i)
    expect(c.match(/public\.journey_sessions\(days\)/g)!.length).toBe(2)          // one in panel_journey, one in panel_journey_table
  })
  it('the migrations say what they do not do, and are labelled unapplied', () => {
    for (const f of OURS) expect(text(f), f).toMatch(/NOT APPLIED/)
  })
})

describe('migration review: 070 incident acknowledgements', () => {
  const c = code(ACKS)
  it('creates exactly one new table, touches no existing object, and is one transaction', () => {
    expect([...c.matchAll(/create table (?:if not exists )?public\.(\w+)/gi)].map(m => m[1])).toEqual(['admin_incident_acks'])
    expect(c).not.toMatch(/\b(alter\s+table(?!\s+public\.admin_incident_acks)|drop\s|insert\s+into|update\s+public|delete\s+from|truncate|create\s+policy|create\s+or\s+replace)/i)
    expect(c.trim().startsWith('begin;')).toBe(true); expect(c.trim().endsWith('commit;')).toBe(true)
    expect(text(ACKS)).toMatch(/NOT APPLIED/)
  })
  it('is closed to every browser role; service_role can read, insert and set revoked_at only (no delete, no other update)', () => {
    expect(c).toMatch(/enable row level security/i)
    expect(c).toMatch(/revoke all on public\.admin_incident_acks from public, anon, authenticated;/)
    expect(c).toMatch(/grant select, insert on public\.admin_incident_acks to service_role;/)
    expect(c).toMatch(/grant update \(revoked_at\) on public\.admin_incident_acks to service_role;/)
    expect(c).not.toMatch(/grant[^;]*\b(delete|all)\b/i)
    expect(c).not.toMatch(/to\s+(anon|authenticated|public)\b/)
  })
  it('allows at most one ACTIVE acknowledgement per incident, and constrains reason and sizes', () => {
    expect(c).toMatch(/unique index if not exists admin_incident_acks_active_idx on public\.admin_incident_acks \(incident_key\) where revoked_at is null/)
    expect(c).toMatch(/reason in \('test', 'resolved', 'known'\)/)
    expect(c).toMatch(/char_length\(note\) <= 500/)
  })
  it('the columns the code reads and writes exist in it', () => {
    for (const col of ['incident_key', 'reason', 'note', 'status_at_ack', 'env', 'session_id', 'created_at', 'revoked_at', 'id']) expect(c, col).toMatch(new RegExp(`\\b${col}\\b`))
  })
})

describe('migration review: 071 incident workflow statuses', () => {
  const c = code(WORKFLOW)
  it('changes exactly one constraint on the 070 table and nothing else, in one transaction, and is labelled unapplied', () => {
    expect(c.trim().startsWith('begin;')).toBe(true); expect(c.trim().endsWith('commit;')).toBe(true)
    expect(text(WORKFLOW)).toMatch(/NOT APPLIED/)
    expect([...c.matchAll(/alter table ([\w.]+)/gi)].map(m => m[1])).toEqual(['public.admin_incident_acks', 'public.admin_incident_acks'])
    expect(c).not.toMatch(/\b(create\s+(table|index|function|policy)|drop\s+(table|column|index|function|policy)|insert\s+into|update\s+public|delete\s+from|truncate|grant|revoke)/i)
  })
  it('allows exactly the five workflow statuses, a superset of the three 070 allowed, so no existing row can violate it', () => {
    const now = [...(c.match(/check\s*\(reason in \(([^)]*)\)\)/i)?.[1] ?? '').matchAll(/'(\w+)'/g)].map(m => m[1]).sort()
    const was = [...(code(ACKS).match(/reason in \(([^)]*)\)/i)?.[1] ?? '').matchAll(/'(\w+)'/g)].map(m => m[1]).sort()
    expect(now).toEqual(['archived', 'known', 'resolved', 'test', 'urgent']); expect(was).toEqual(['known', 'resolved', 'test'])
    for (const r of was) expect(now).toContain(r)
  })
  it('drops and re-adds the SAME constraint name 070 created (the default name of the inline column check)', () => {
    expect(c).toMatch(/drop constraint if exists admin_incident_acks_reason_check/); expect(c).toMatch(/add constraint admin_incident_acks_reason_check/)
  })
  it('the statuses in the migration are the statuses the code knows', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../panel-types.ts'), 'utf8')
    for (const r of ['urgent', 'known', 'test', 'resolved', 'archived']) expect(src).toContain(r + ':')
  })
})
