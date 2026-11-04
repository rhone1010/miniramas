import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// One ordered log shared by the audit store and the settings tables, to prove audit-before-write.
const s = vi.hoisted(() => ({
  admin: true as boolean,
  log: [] as string[],
  beforeRow: null as any,
  readError: false,
  failWrite: false,
}))
vi.mock('@/lib/admin/auth', () => ({
  isAdmin: async () => s.admin,
  getAdminSession: async () => (s.admin ? { id: 'sess-1', mode: 'v2' } : null),
  signOutEverywhere: async () => 2,
}))
vi.mock('@/lib/supabase', () => {
  const builder = (table: string) => {
    const api: any = {
      select: () => api, eq: () => api,
      maybeSingle: async () => (s.readError ? { data: null, error: { message: 'read failed' } } : { data: s.beforeRow, error: null }),
      update: () => { api._op = 'update'; return api }, delete: () => { api._op = 'delete'; return api },
      upsert: async () => { s.log.push(`write:${table}`); return { error: s.failWrite ? { message: 'write failed' } : null } },
      then: (res: any) => { s.log.push(`write:${table}`); res({ error: s.failWrite ? { message: 'write failed' } : null }) },
    }
    return api
  }
  return { supabaseAdmin: { from: (t: string) => builder(t) } }
})

import { POST as settings } from '../../../app/api/admin/settings/route'
import { POST as logoutAll } from '../../../app/api/admin/auth/logout-all/route'
import { __setAdminStoreForTests } from '../security-store'
import { memoryAdminStore, type MemoryStore } from '../security-store.memory'

let store: MemoryStore
beforeEach(() => {
  s.admin = true; s.log = []; s.beforeRow = null; s.readError = false; s.failWrite = false
  process.env.VERCEL_ENV = 'production'; process.env.ADMIN_SECURITY_V2 = '1'
  store = memoryAdminStore()
  const insert = store.insertAudit.bind(store)
  store.insertAudit = async (e) => { s.log.push(`audit:${e.outcome}`); return insert(e) }
  __setAdminStoreForTests(store)
})
afterEach(() => { __setAdminStoreForTests(null); delete process.env.ADMIN_SECURITY_V2; delete process.env.VERCEL_ENV })

const post = (b: unknown) => new Request('http://x/api/admin/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })
const qa = { kind: 'qa', series: 'portraits', source_strictness: 7, render_strictness: 6, qa_enabled: false }

describe('audit of successful changes', () => {
  it('qa: writes the audit row first, then the change, with who/what/before/after/environment', async () => {
    s.beforeRow = { source_strictness: 5, render_strictness: 5, qa_enabled: true }
    expect((await settings(post(qa))).status).toBe(200)
    expect(s.log).toEqual(['audit:requested', 'write:qa_settings'])
    expect(store.audit).toHaveLength(1)
    expect(store.audit[0]).toMatchObject({
      session_id: 'sess-1', action: 'settings.qa', target: 'portraits', env: 'production', outcome: 'requested',
      before: { source_strictness: 5, render_strictness: 5, qa_enabled: true },
      after: { source_strictness: 7, render_strictness: 6, qa_enabled: false },
    })
  })
  it('flag, print_upscale and print_upscale_clear are audited too', async () => {
    s.beforeRow = { fulfilment: false }
    await settings(post({ kind: 'flag', owner_key: 'owner-1', fulfilment: true }))
    s.beforeRow = { scope: 'global', version: 3, provider: 'replicate' }
    await settings(post({ kind: 'print_upscale', scope: 'global', patch: { provider: 'pruna' } }))
    await settings(post({ kind: 'print_upscale_clear', scope: 'sku:GLOBAL-CAN-8X8' }))
    expect(store.audit.map(a => `${a.action}:${a.target}`)).toEqual([
      'settings.flag:owner-1', 'settings.print_upscale:global', 'settings.print_upscale_clear:sku:GLOBAL-CAN-8X8',
    ])
    expect(store.audit[1].after).toMatchObject({ scope: 'global', provider: 'pruna', version: 4 })
    expect(store.audit[1].before).toMatchObject({ version: 3 })
  })
  it('records no credential-like content', async () => {
    process.env.ADMIN_PASSWORD = 'hunter2-not-real'; process.env.ADMIN_COOKIE_SECRET = 'cookie-secret-not-real'
    await settings(post(qa))
    const dump = JSON.stringify(store.audit)
    expect(dump).not.toContain('hunter2-not-real')
    expect(dump).not.toContain('cookie-secret-not-real')
    expect(dump).not.toMatch(/password|token|secret|api[_-]?key/i)
  })
  it('requests that fail validation, authorization or the environment check leave no audit row', async () => {
    await settings(post({ ...qa, source_strictness: 99 }))
    await settings(post({ kind: 'nope' }))
    s.admin = false; await settings(post(qa)); s.admin = true
    process.env.VERCEL_ENV = 'preview'; await settings(post(qa))
    expect(store.audit).toHaveLength(0)
    expect(s.log).toHaveLength(0)
  })
})

describe('audit failure handling', () => {
  it('refuses the change (503) and writes nothing when the audit cannot be recorded', async () => {
    store.failing.add('insertAudit')
    const res = await settings(post(qa))
    expect(res.status).toBe(503)
    expect((await res.json()).error).toBe('audit_unavailable')
    expect(s.log.filter(l => l.startsWith('write:'))).toHaveLength(0)
  })
  it('refuses the change when the current values cannot be read for the record', async () => {
    s.readError = true
    expect((await settings(post(qa))).status).toBe(503)
    expect(s.log.filter(l => l.startsWith('write:'))).toHaveLength(0)
    expect(store.audit).toHaveLength(0)
  })
  it('a change that fails after auditing leaves a linked failed row and returns 500', async () => {
    s.failWrite = true
    const res = await settings(post(qa))
    expect(res.status).toBe(500)
    expect(store.audit.map(a => a.outcome)).toEqual(['requested', 'failed'])
    expect(store.audit[1].ref_id).toBe(store.audit[0].id)
  })
  it('failing to record the failure does not hide the original 500', async () => {
    s.failWrite = true
    const insert = store.insertAudit.bind(store)
    store.insertAudit = async (e) => { if (e.outcome === 'failed') throw new Error('audit down'); return insert(e) }
    expect((await settings(post(qa))).status).toBe(500)
  })
})

describe('flag off (the default): audit is dormant', () => {
  it('changes still work and the audit tables are never touched', async () => {
    delete process.env.ADMIN_SECURITY_V2
    store.failing.add('insertAudit')
    expect((await settings(post(qa))).status).toBe(200)
    expect(store.audit).toHaveLength(0)
    expect(s.log).toEqual(['write:qa_settings'])
  })
})

describe('sign-out-everywhere audit', () => {
  it('is recorded before the revoke, and an audit outage does not block it', async () => {
    expect((await logoutAll()).status).toBe(200)
    expect(store.audit[0]).toMatchObject({ action: 'auth.sign_out_everywhere', session_id: 'sess-1' })
    store.audit = []; store.failing.add('insertAudit')
    expect((await logoutAll()).status).toBe(200)
  })
})
