import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { memoryJobStore, memoryStorage } from '../../v1/print/upscale/store'

const s = vi.hoisted(() => ({ admin: true, store: null as any, storage: null as any, complete: vi.fn(), log: [] as string[] }))
vi.mock('@/lib/admin/auth', () => ({
  isAdmin: async () => s.admin,
  getAdminSession: async () => (s.admin ? { id: 'sess-1', mode: 'v2' } : null),
}))
vi.mock('@/lib/v1/print/complete', () => ({ completePrintOrder: s.complete }))
vi.mock('@/lib/v1/print/upscale/runtime', () => ({ assetRuntime: () => ({ store: s.store, storage: s.storage }) }))
vi.mock('@/lib/v1/print/upscale/pipeline', () => ({ pipelineState: async () => ({ flag: true, active: true, reason: null, problems: [] }) }))
vi.mock('@/lib/supabase', () => ({ supabaseAdmin: { from: () => ({}) } }))

import { POST } from '../../../app/api/admin/print-assets/route'
import { __setAdminStoreForTests } from '../security-store'
import { __resetSecurityModeForTests } from '../security-mode'
import { memoryAdminStore, type MemoryStore } from '../security-store.memory'

let audit: MemoryStore
const post = (b: unknown) => new Request('http://x/api/admin/print-assets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })

const held = async (status: 'review' | 'failed', over: object = {}) => {
  const j = await s.store.enqueue({ order_id: 'o1', item_index: 0, render_id: 'r', sku: 'GLOBAL-FAP-8X8', size: '8x8', finish: 'fine_art', source_kind: 'owned' })
  Object.assign(s.store.jobs.get(j.id)!, { status, final_path: `${j.id}/final.jpg`, final_sha256: 'a'.repeat(64), input_path: `${j.id}/composition.png`, review_reason: 'qa_uncertain', ...over })
  return j.id as string
}

beforeEach(() => {
  s.admin = true; s.log = []; s.store = memoryJobStore(); s.storage = memoryStorage()
  s.complete.mockReset().mockImplementation(async () => { s.log.push('order:placed'); return { status: 'placed' } })
  process.env.VERCEL_ENV = 'production'; process.env.ADMIN_SECURITY_V2 = '1'
  delete process.env.ADMIN_ALLOW_NONPROD_WRITES
  audit = memoryAdminStore()
  const insert = audit.insertAudit.bind(audit)
  audit.insertAudit = async (e) => { s.log.push(`audit:${e.outcome}`); return insert(e) }
  __setAdminStoreForTests(audit); __resetSecurityModeForTests()
})
afterEach(() => { __setAdminStoreForTests(null); delete process.env.ADMIN_SECURITY_V2; delete process.env.VERCEL_ENV })

describe('environment write guard on print-assets', () => {
  it('Preview and local are refused (403) before anything is read or changed', async () => {
    const id = await held('review')
    for (const env of ['preview', undefined]) {
      if (env) process.env.VERCEL_ENV = env; else delete process.env.VERCEL_ENV
      const res = await POST(post({ action: 'review', job_id: id, decision: 'approved' }))
      expect(res.status).toBe(403)
    }
    expect(s.store.jobs.get(id)!.status).toBe('review')
    expect(s.complete).not.toHaveBeenCalled()
    expect(audit.audit).toHaveLength(0)
  })
  it('the override re-enables it; 401 still comes first without a session', async () => {
    const id = await held('review')
    process.env.VERCEL_ENV = 'preview'; process.env.ADMIN_ALLOW_NONPROD_WRITES = '1'
    expect((await POST(post({ action: 'review', job_id: id, decision: 'rejected' }))).status).toBe(200)
    s.admin = false; process.env.ADMIN_ALLOW_NONPROD_WRITES = '0'
    expect((await POST(post({ action: 'review', job_id: id, decision: 'rejected' }))).status).toBe(401)
  })
})

describe('audit of print-assets mutations', () => {
  it('approval: audit row first, then the decision, then the order, then an outcome row', async () => {
    const id = await held('review')
    const res = await POST(post({ action: 'review', job_id: id, decision: 'approved', note: 'looks right' }))
    expect(res.status).toBe(200)
    expect(s.log).toEqual(['audit:requested', 'order:placed', 'audit:recorded'])
    const [req, outcome] = audit.audit
    expect(req).toMatchObject({ action: 'print_assets.review', target: id, session_id: 'sess-1', env: 'production',
      before: { status: 'review', order_id: 'o1', sku: 'GLOBAL-FAP-8X8' }, after: { decision: 'approved', note: 'looks right' } })
    expect(outcome).toMatchObject({ outcome: 'recorded', ref_id: req.id, after: { status: 'approved', order_status: 'placed' } })
  })
  it('rejection is audited and places nothing', async () => {
    const id = await held('review')
    expect((await POST(post({ action: 'review', job_id: id, decision: 'rejected', note: 'blurry' }))).status).toBe(200)
    expect(audit.audit[0]).toMatchObject({ action: 'print_assets.review', after: { decision: 'rejected', note: 'blurry' } })
    expect(s.complete).not.toHaveBeenCalled()
  })
  it('retry (reset) is audited', async () => {
    const id = await held('failed', { error: 'x', final_path: null, output_path: 'o', attempts: 9 })
    expect((await POST(post({ action: 'reset', job_id: id }))).status).toBe(200)
    expect(audit.audit[0]).toMatchObject({ action: 'print_assets.reset', target: id, before: { status: 'failed', attempts: 9 }, after: { status: 'finishing' } })
  })
  it('REFUSES the change (503) and changes nothing when the audit cannot be written', async () => {
    const id = await held('review')
    audit.failing.add('insertAudit')
    const res = await POST(post({ action: 'review', job_id: id, decision: 'approved' }))
    expect(res.status).toBe(503)
    expect((await res.json()).error).toBe('audit_unavailable')
    expect(s.store.jobs.get(id)!.status).toBe('review')
    expect(s.complete).not.toHaveBeenCalled()
    const failed = await held('failed', { error: 'x', final_path: null, output_path: 'o' })
    expect((await POST(post({ action: 'reset', job_id: failed }))).status).toBe(503)
    expect(s.store.jobs.get(failed)!.status).toBe('failed')
  })
  it('a review that fails after auditing leaves a linked failed row', async () => {
    const id = await held('review')
    s.store.review = async () => { throw new Error('job_not_in_review') }
    expect((await POST(post({ action: 'review', job_id: id, decision: 'approved' }))).status).toBe(409)
    expect(audit.audit.map(a => a.outcome)).toEqual(['requested', 'failed'])
    expect(audit.audit[1].ref_id).toBe(audit.audit[0].id)
  })
  it('requests refused for validation leave no audit row', async () => {
    const noFile = await held('review', { final_path: null })
    await POST(post({ action: 'review', job_id: noFile, decision: 'approved' }))
    await POST(post({ action: 'review', job_id: 'not-a-uuid', decision: 'approved' }))
    await POST(post({ action: 'review', job_id: noFile, decision: 'maybe' }))
    expect(audit.audit).toHaveLength(0)
  })
  it('flag off: works as before and never touches the audit tables', async () => {
    delete process.env.ADMIN_SECURITY_V2; __resetSecurityModeForTests()
    audit.failing.add('insertAudit')
    const id = await held('review')
    expect((await POST(post({ action: 'review', job_id: id, decision: 'rejected' }))).status).toBe(200)
    expect(audit.audit).toHaveLength(0)
  })
})

describe('every Admin mutation endpoint is accounted for', () => {
  const root = path.resolve(__dirname, '../../../app/api/admin')
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(d, e.name)) : e.name === 'route.ts' ? [path.join(d, e.name)] : [])
  const mutating = walk(root).flatMap(f => {
    const src = fs.readFileSync(f, 'utf8')
    return [...src.matchAll(/export async function (POST|PUT|PATCH|DELETE)\b/g)].map(m => ({
      route: path.relative(root, f).replace(/\\/g, '/'), method: m[1], src,
    }))
  })

  // Session endpoints change only Admin's own sessions. Everything else changes shared data and must carry the
  // environment write guard. A NEW mutating route fails this test until it is added here on purpose.
  const SESSION_ONLY = new Set(['auth/login/route.ts', 'auth/logout/route.ts', 'auth/logout-all/route.ts'])
  const SHARED_DATA = new Set(['settings/route.ts', 'print-assets/route.ts', 'acks/route.ts'])   // acks: one note in admin_incident_acks (migration 070)

  it('lists exactly the known mutating routes', () => {
    expect(new Set(mutating.map(m => m.route))).toEqual(new Set([...SESSION_ONLY, ...SHARED_DATA]))
  })
  it('every shared-data mutation checks the session, the environment guard and the audit', () => {
    for (const m of mutating.filter(x => SHARED_DATA.has(x.route))) {
      expect(m.src, m.route).toContain('isAdmin()')
      expect(m.src, m.route).toContain('adminWritesAllowed()')
      expect(m.src, m.route).toMatch(/beginAudit/)
    }
  })
  it('the guard runs after the session check and before the body is read', () => {
    for (const m of mutating.filter(x => SHARED_DATA.has(x.route))) {
      const i = m.src.indexOf('isAdmin()'), g = m.src.indexOf('adminWritesAllowed()'), b = m.src.indexOf('req.json()')
      expect(i, m.route).toBeLessThan(g); expect(g, m.route).toBeLessThan(b)
    }
  })
})
