// Acknowledging an incident: it must only MOVE the incident out of the count, never hide it, never touch an order,
// lapse when the situation changes, be audited before it is written, and be refused for anyone but the Production Admin.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const s = vi.hoisted(() => ({
  admin: true as boolean,
  log: [] as string[],
  writes: [] as Array<{ table: string; op: string; payload: any }>,
  error: null as null | { message: string; code?: string },
}))
vi.mock('@/lib/admin/auth', () => ({
  isAdmin: async () => s.admin,
  getAdminSession: async () => (s.admin ? { id: 'sess-1', mode: 'v2' } : null),
}))
vi.mock('@/lib/supabase', () => {
  const builder = (table: string) => {
    const api: any = {
      insert: (p: any) => { api._op = 'insert'; api._p = p; return api },
      update: (p: any) => { api._op = 'update'; api._p = p; return api },
      eq: () => api, is: () => api,
      then: (res: any) => { s.log.push(`write:${table}`); s.writes.push({ table, op: api._op, payload: api._p }); res({ error: s.error }) },
    }
    return api
  }
  return { supabaseAdmin: { from: (t: string) => builder(t) } }
})

import { POST as acks } from '../../../app/api/admin/acks/route'
import { __setAdminStoreForTests } from '../security-store'
import { memoryAdminStore, type MemoryStore } from '../security-store.memory'
import { buildAttention } from '../attention'
import { isIncidentKey } from '../ack-key'
import { sampleEvidence, samplePanel, SAMPLE_NOW } from './fixtures/panel-sample'
import type { AckRow } from '../panel-types'

let store: MemoryStore
beforeEach(() => {
  s.admin = true; s.log = []; s.writes = []; s.error = null
  process.env.VERCEL_ENV = 'production'; process.env.ADMIN_SECURITY_V2 = '1'
  store = memoryAdminStore()
  const insert = store.insertAudit.bind(store)
  store.insertAudit = async (e) => { s.log.push(`audit:${e.outcome}`); return insert(e) }
  __setAdminStoreForTests(store)
})
afterEach(() => { __setAdminStoreForTests(null); delete process.env.ADMIN_SECURITY_V2; delete process.env.VERCEL_ENV })

const post = (b: unknown) => new Request('http://x/api/admin/acks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })
const KEY = 'order:2c9ac470-b543-4b4b-b66d-3c8fd1b25b5c'
const ack = { action: 'ack', key: KEY, reason: 'test', note: '', status: 'Error, not placed' }

describe('the acknowledgement endpoint', () => {
  it('writes the audit row FIRST, then one note in admin_incident_acks and nothing else', async () => {
    const r = await acks(post({ ...ack, note: 'my own test order' }))
    expect(r.status).toBe(200)
    expect(s.log).toEqual(['audit:requested', 'write:admin_incident_acks'])
    expect(s.writes).toHaveLength(1)
    expect(s.writes[0]).toMatchObject({ table: 'admin_incident_acks', op: 'insert', payload: { incident_key: KEY, reason: 'test', note: 'my own test order', status_at_ack: 'Error, not placed', env: 'production', session_id: 'sess-1' } })
    expect(store.audit[0]).toMatchObject({ action: 'incident.ack', target: KEY, session_id: 'sess-1', env: 'production' })
  })
  it('never touches an order, purchase, payment or generation table', async () => {
    await acks(post(ack)); await acks(post({ action: 'revoke', key: KEY }))
    expect(new Set(s.writes.map(w => w.table))).toEqual(new Set(['admin_incident_acks']))
  })
  it('restoring sets revoked_at only (history is kept) and is audited', async () => {
    expect((await acks(post({ action: 'revoke', key: KEY }))).status).toBe(200)
    expect(s.writes[0].op).toBe('update'); expect(Object.keys(s.writes[0].payload)).toEqual(['revoked_at'])
    expect(store.audit[0]).toMatchObject({ action: 'incident.unack', target: KEY })
  })
  it('refuses without an Admin session (401) and writes nothing', async () => {
    s.admin = false
    expect((await acks(post(ack))).status).toBe(401); expect(s.writes).toEqual([]); expect(store.audit).toEqual([])
  })
  it('refuses writes from Preview or local (403), like every other Admin write', async () => {
    process.env.VERCEL_ENV = 'preview'; delete process.env.ADMIN_ALLOW_PREVIEW_WRITES
    const r = await acks(post(ack))
    expect(r.status).toBe(403); expect(s.writes).toEqual([])
  })
  it('refuses keys the Admin does not produce, bad reasons, a missing status, and a missing note for non-test reasons', async () => {
    for (const bad of [
      { ...ack, key: 'print_orders;drop table x' }, { ...ack, key: '' }, { ...ack, key: 'order:' }, { ...ack, key: 'x'.repeat(300) },
      { ...ack, reason: 'ignore' }, { ...ack, status: '' }, { ...ack, status: 's'.repeat(200) },
      { ...ack, reason: 'resolved', note: '' }, { ...ack, reason: 'known', note: 'ok' }, { action: 'delete', key: KEY },
    ]) { expect((await acks(post(bad))).status, JSON.stringify(bad).slice(0, 60)).toBe(400) }
    expect(s.writes).toEqual([])
  })
  it('a resolved/known acknowledgement with a real note is accepted; the note is capped at 500', async () => {
    expect((await acks(post({ ...ack, reason: 'resolved', note: 'Refunded in Stripe on 6 Nov ' + 'x'.repeat(600) }))).status).toBe(200)
    expect(s.writes[0].payload.note.length).toBe(500)
  })
  it('an unauditable change is refused (503) and nothing is written', async () => {
    store.insertAudit = async () => { throw new Error('db down') }
    expect((await acks(post(ack))).status).toBe(503); expect(s.writes).toEqual([])
  })
  it('a missing table (migration 070 not applied) answers not_installed, and the failure is audited', async () => {
    s.error = { message: 'relation "public.admin_incident_acks" does not exist', code: '42P01' }
    const r = await acks(post(ack))
    expect(r.status).toBe(409); expect(await r.json()).toEqual({ error: 'not_installed' })
    expect(s.log).toEqual(['audit:requested', 'write:admin_incident_acks', 'audit:failed'])
  })
  it('acknowledging twice is not an error (the unique index answers 23505)', async () => {
    s.error = { message: 'duplicate key', code: '23505' }
    const r = await acks(post(ack)); expect(r.status).toBe(200); expect(await r.json()).toMatchObject({ ok: true, already: true })
  })
  it('the key shape accepts what the Admin generates and nothing looser', () => {
    for (const k of [KEY, 'purchase:11111111-2222-3333-4444-555555555555', 'gift:sess1:mug-11oz:marionettes', 'incident:INC-20261105-AB12', 'orders-in-error-older']) expect(isIncidentKey(k), k).toBe(true)
    for (const k of ['', 'order', 'order:', 'other:abc', 'order:a b', "order:a'b", 'order:a;b', null, 42, 'orders-in-error-older2']) expect(isIncidentKey(k), String(k)).toBe(false)
  })
})

describe('what acknowledging does to Needs attention', () => {
  const now = new Date(SAMPLE_NOW)
  const base = () => buildAttention({ evidence: sampleEvidence(), fulfilment: samplePanel().fulfilment, health: samplePanel().health, overview: samplePanel().overview, now })
  const mk = (key: string, status: string, reason: AckRow['reason'] = 'test'): AckRow => ({ id: 'a1', incident_key: key, reason, note: null, status_at_ack: status, created_at: SAMPLE_NOW })

  it('with no acknowledgements (070 not installed) nothing changes and acknowledging is not offered', () => {
    const a = base()
    expect(a.ackAvailable).toBe(false); expect(a.acknowledged).toEqual([]); expect(a.incidents.length).toBeGreaterThan(0)
  })
  it('an installed-but-empty list offers acknowledging and changes nothing else', () => {
    const a = buildAttention({ evidence: sampleEvidence(), fulfilment: samplePanel().fulfilment, health: samplePanel().health, overview: samplePanel().overview, now, acks: [] })
    expect(a.ackAvailable).toBe(true)
    expect(a.incidents.map(i => i.key)).toEqual(base().incidents.map(i => i.key))
    expect(a.counts).toEqual(base().counts)
  })
  it('an acknowledged incident leaves the count and the list, and is kept in Acknowledged with its note', () => {
    const b = base(); const target = b.incidents.find(i => i.severity !== 'info')!
    const a = buildAttention({ evidence: sampleEvidence(), fulfilment: samplePanel().fulfilment, health: samplePanel().health, overview: samplePanel().overview, now, acks: [mk(target.key, target.status)] })
    expect(a.incidents.find(i => i.key === target.key)).toBeUndefined()
    expect(a.acknowledged.map(x => x.incident.key)).toEqual([target.key])
    expect(a.alertCount).toBe(b.alertCount - 1)
    expect(a.incidents.length + a.acknowledged.length).toBe(b.incidents.length)     // nothing disappeared
  })
  it('it LAPSES when the incident status has changed since: the incident returns to the count', () => {
    const b = base(); const target = b.incidents.find(i => i.severity !== 'info')!
    const a = buildAttention({ evidence: sampleEvidence(), fulfilment: samplePanel().fulfilment, health: samplePanel().health, overview: samplePanel().overview, now, acks: [mk(target.key, 'Some earlier status')] })
    expect(a.incidents.find(i => i.key === target.key)).toBeDefined()
    expect(a.acknowledged).toEqual([]); expect(a.lapsed).toEqual([target.key]); expect(a.alertCount).toBe(b.alertCount)
  })
  it('an acknowledgement for something that is no longer an incident is simply ignored', () => {
    const a = buildAttention({ evidence: sampleEvidence(), fulfilment: samplePanel().fulfilment, health: samplePanel().health, overview: samplePanel().overview, now, acks: [mk('order:gone', 'Error, not placed')] })
    expect(a.acknowledged).toEqual([]); expect(a.lapsed).toEqual([]); expect(a.counts).toEqual(base().counts)
  })
  it('acknowledging does not change severity or payment classification of the incident it moves', () => {
    const b = base(); const target = b.incidents[0]
    const a = buildAttention({ evidence: sampleEvidence(), fulfilment: samplePanel().fulfilment, health: samplePanel().health, overview: samplePanel().overview, now, acks: [mk(target.key, target.status, 'resolved')] })
    expect(a.acknowledged[0].incident).toEqual(target)
  })
})

describe('what the screen shows', async () => {
  const { createElement } = await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { NeedsAttention } = await import('../../../app/admin/attention-ui')
  const now = new Date(SAMPLE_NOW)
  const args = (acks: AckRow[] | null) => ({ evidence: sampleEvidence(), fulfilment: samplePanel().fulfilment, health: samplePanel().health, overview: samplePanel().overview, now, acks })
  const actions = { ack: async () => null, restore: async () => null }

  it('offers "Acknowledge" only when 070 is installed; otherwise no form at all', () => {
    const without = renderToStaticMarkup(createElement(NeedsAttention, { a: buildAttention(args(null)), onGo: () => {} }))
    const withIt = renderToStaticMarkup(createElement(NeedsAttention, { a: buildAttention(args([])), onGo: () => {}, actions }))
    expect(without).not.toContain('a-ackform'); expect(without).not.toContain('Mark as'); expect(withIt).toContain('a-ackform'); expect(withIt).toContain('>Acknowledge</button>')
    expect(withIt).toContain('Test or sample data'); expect(withIt).toContain('Already resolved'); expect(withIt).toContain('Known issue, being handled')
  })
  it('lists acknowledged incidents in a separate section with reason, note and a Restore button; the header counts exclude them', () => {
    const b = buildAttention(args([]))
    const t = b.incidents.find(i => i.severity !== 'info')!
    const a = buildAttention(args([{ id: 'a', incident_key: t.key, reason: 'known', note: 'Refund in progress', status_at_ack: t.status, created_at: SAMPLE_NOW }]))
    const html = renderToStaticMarkup(createElement(NeedsAttention, { a, onGo: () => {}, actions }))
    expect(html).toContain('Acknowledged (1)'); expect(html).toContain('Known issue, being handled'); expect(html).toContain('Refund in progress'); expect(html).toContain('Restore to Needs attention')
    expect(a.alertCount).toBe(b.alertCount - 1)
  })
  it('still says AI Solver is unavailable, and never presents acknowledging as a fix', () => {
    const html = renderToStaticMarkup(createElement(NeedsAttention, { a: buildAttention(args([])), onGo: () => {}, actions }))
    expect(html).toMatch(/disabled=""[^>]*>Launch AI Solver</); expect(html).toContain('Moves it out of the count. It returns if its status changes.')
  })
})
