import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const jar = vi.hoisted(() => ({ map: new Map<string, string>() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (jar.map.has(n) ? { value: jar.map.get(n)! } : undefined),
    set: (n: string, v: string, o?: { maxAge?: number }) => { if (o?.maxAge === 0 || v === '') jar.map.delete(n); else jar.map.set(n, v) },
  }),
}))

import { securityV2Active, securityStatus, __resetSecurityModeForTests } from '../security-mode'
import { __setAdminStoreForTests } from '../security-store'
import { memoryAdminStore, type MemoryStore } from '../security-store.memory'
import { isAdmin, startAdminSession, signOutEverywhere } from '../auth'
import { beginAudit } from '../audit'
import { POST as login } from '../../../app/api/admin/auth/login/route'
import { POST as logoutAll } from '../../../app/api/admin/auth/logout-all/route'

let store: MemoryStore
let schemaChecks = 0
const loginReq = (password: string) => new Request('http://x/api/admin/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-vercel-forwarded-for': '203.0.113.9' }, body: JSON.stringify({ password }),
}) as any

beforeEach(() => {
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => { fn(); return 0 }) as any)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-04T12:00:00Z'))
  vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {})
  process.env.ADMIN_COOKIE_SECRET = 'test-secret-not-real'; process.env.ADMIN_PASSWORD = 'correct horse'
  delete process.env.ADMIN_SECURITY_V2
  jar.map.clear(); schemaChecks = 0
  store = memoryAdminStore()
  const check = store.schemaReady.bind(store)
  store.schemaReady = async () => { schemaChecks++; return check() }
  __setAdminStoreForTests(store); __resetSecurityModeForTests()
})
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); __setAdminStoreForTests(null); delete process.env.ADMIN_SECURITY_V2 })

describe('the flag alone is not enough: migration 063 must be installed', () => {
  it('flag unset: inactive, and the database is never asked', async () => {
    store.failing.add('schemaReady')
    expect(await securityV2Active()).toBe(false)
    expect(await securityStatus()).toBe('off')
    expect(schemaChecks).toBe(0)
  })

  it('flag set but tables missing: INACTIVE, with the status saying why', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'; store.schemaMissing = true
    expect(await securityV2Active()).toBe(false)
    expect(await securityStatus()).toBe('flag_on_migration_missing')
  })

  it('flag set, tables missing: sign-in still works the original way and touches none of the new tables', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'; store.schemaMissing = true
    // None of these may be called: they would all fail if 063 were missing.
    for (const m of ['recordAttempt', 'countAttempts', 'createSession', 'findSession', 'insertAudit', 'revokeAllSessions', 'hasRecentSessionFromClient'] as const) store.failing.add(m)

    expect((await login(loginReq('wrong'))).status).toBe(401)
    expect((await login(loginReq('correct horse'))).status).toBe(200)
    expect(await isAdmin()).toBe(true)                       // legacy signed cookie
    expect(store.sessions).toHaveLength(0)
    expect(store.attempts).toHaveLength(0)
  })

  it('flag set, tables missing: audit and sign-out-everywhere are dormant, not erroring', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'; store.schemaMissing = true
    await startAdminSession()
    store.failing.add('insertAudit'); store.failing.add('revokeAllSessions')
    expect(await beginAudit({ action: 'settings.qa', target: 'portraits', before: null, after: null })).toEqual({ id: null, sessionId: null })
    expect(await signOutEverywhere()).toBeNull()
    expect((await logoutAll()).status).toBe(409)
    expect(store.audit).toHaveLength(0)
  })

  it('flag set and tables present: active', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'
    expect(await securityV2Active()).toBe(true)
    expect(await securityStatus()).toBe('active')
    expect((await login(loginReq('correct horse'))).status).toBe(200)
    expect(store.sessions).toHaveLength(1)
  })

  it('switches on by itself, within a minute, once 063 is installed', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'; store.schemaMissing = true
    expect(await securityV2Active()).toBe(false)
    store.schemaMissing = false
    expect(await securityV2Active()).toBe(false)             // still inside the 30 s recheck interval
    vi.setSystemTime(new Date(Date.now() + 31_000))
    expect(await securityV2Active()).toBe(true)
  })

  it('does not hammer the database: a ready answer is reused for five minutes, then rechecked', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'
    for (let i = 0; i < 20; i++) await securityV2Active()
    expect(schemaChecks).toBe(1)
    vi.setSystemTime(new Date(Date.now() + 5 * 60_000 + 1000)); await securityV2Active()
    expect(schemaChecks).toBe(2)
  })

  it('a database fault is NOT read as "not installed": protections stay on and fail closed', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'
    store.failing.add('schemaReady'); store.failing.add('countAttempts')
    expect(await securityV2Active()).toBe(true)
    expect((await login(loginReq('correct horse'))).status).toBe(503)      // refused, not downgraded to legacy
    expect(await isAdmin()).toBe(false)
  })

  it('a fault that is not cached cannot stick: the next good answer is used', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'
    store.failing.add('schemaReady'); expect(await securityV2Active()).toBe(true)
    store.failing.clear(); store.schemaMissing = true
    expect(await securityV2Active()).toBe(false)
  })

  it('cookies from before the switch are not accepted afterwards (a sign-in is needed once)', async () => {
    process.env.ADMIN_SECURITY_V2 = '1'; store.schemaMissing = true
    await startAdminSession()                                // legacy cookie
    expect(await isAdmin()).toBe(true)
    store.schemaMissing = false; vi.setSystemTime(new Date(Date.now() + 31_000))
    expect(await isAdmin()).toBe(false)
  })
})
