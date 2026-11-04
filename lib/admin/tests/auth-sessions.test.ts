import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Cookie jar standing in for next/headers. Setting maxAge 0 / empty value deletes, like a browser.
const jar = vi.hoisted(() => ({ map: new Map<string, string>() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (jar.map.has(n) ? { value: jar.map.get(n)! } : undefined),
    set: (n: string, v: string, o?: { maxAge?: number }) => { if (o?.maxAge === 0 || v === '') jar.map.delete(n); else jar.map.set(n, v) },
  }),
  headers: async () => new Headers(),
}))

import {
  startAdminSession, getAdminSession, isAdmin, endAdminSession, signOutEverywhere, hashSessionToken, setAdminCookie,
} from '../auth'
import { __setAdminStoreForTests } from '../security-store'
import { memoryAdminStore, type MemoryStore } from '../security-store.memory'
import { POST as logoutAll } from '../../../app/api/admin/auth/logout-all/route'
import { POST as logout } from '../../../app/api/admin/auth/logout/route'
import { POST as login } from '../../../app/api/admin/auth/login/route'

const COOKIE = 'minirama_admin'
const DAY = 24 * 60 * 60 * 1000
let store: MemoryStore

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-04T12:00:00Z'))
  process.env.ADMIN_COOKIE_SECRET = 'test-secret-not-real'
  process.env.ADMIN_PASSWORD = 'correct horse'
  delete process.env.ADMIN_SECURITY_V2
  jar.map.clear()
  store = memoryAdminStore()
  __setAdminStoreForTests(store)
})
afterEach(() => { vi.useRealTimers(); __setAdminStoreForTests(null); delete process.env.ADMIN_SECURITY_V2 })

const useV2 = () => { process.env.ADMIN_SECURITY_V2 = '1' }
const body = (o: unknown) => new Request('http://x/api/admin/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) })

describe('legacy mode (default): behavior unchanged', () => {
  it('signs in with the signed cookie and keeps no server state', async () => {
    const s = await startAdminSession()
    expect(s).toEqual({ id: null, mode: 'legacy' })
    expect(await isAdmin()).toBe(true)
    expect(store.sessions).toHaveLength(0)
  })
  it('rejects a tampered cookie and an expired one', async () => {
    await setAdminCookie()
    const good = jar.map.get(COOKIE)!
    jar.map.set(COOKIE, good.replace(/.$/, c => (c === '0' ? '1' : '0')))
    expect(await isAdmin()).toBe(false)
    jar.map.set(COOKIE, good)
    expect(await isAdmin()).toBe(true)
    vi.setSystemTime(new Date(Date.now() + 8 * DAY))
    expect(await isAdmin()).toBe(false)
  })
  it('has no cookie, no access', async () => { expect(await isAdmin()).toBe(false) })
  it('logout only clears the browser copy; sign-out-everywhere reports it is unsupported', async () => {
    await startAdminSession()
    expect(await endAdminSession()).toBe('cookie_only')
    expect(await isAdmin()).toBe(false)
    expect(await signOutEverywhere()).toBeNull()
  })
})

describe('v2 sessions', () => {
  it('stores only a keyed hash of the token, never the token', async () => {
    useV2()
    const s = await startAdminSession({ ipHash: 'iphash', userAgent: 'UA' })
    const token = jar.map.get(COOKIE)!
    expect(s.mode).toBe('v2')
    expect(store.sessions).toHaveLength(1)
    const row = store.sessions[0]
    expect(row.token_hash).toBe(hashSessionToken(token))
    expect(row.token_hash).not.toContain(token)
    expect(JSON.stringify(store.sessions)).not.toContain(token)
    expect(token.length).toBeGreaterThanOrEqual(43)   // 256 bits, base64url
    expect(await isAdmin()).toBe(true)
  })
  it('does not accept a legacy cookie once v2 is on', async () => {
    await setAdminCookie()                // legacy signed cookie
    expect(await isAdmin()).toBe(true)
    useV2()
    expect(await isAdmin()).toBe(false)
  })
  it('expires after seven days', async () => {
    useV2(); await startAdminSession()
    vi.setSystemTime(new Date(Date.now() + 6 * DAY)); expect(await isAdmin()).toBe(true)
    vi.setSystemTime(new Date(Date.now() + 2 * DAY)); expect(await isAdmin()).toBe(false)
  })
  it('a revoked session fails even with a valid, unexpired cookie', async () => {
    useV2(); const s = await startAdminSession()
    const copy = jar.map.get(COOKIE)!
    await store.revokeSession(s.id!, 'test')
    expect(await isAdmin()).toBe(false)
    jar.map.set(COOKIE, copy)             // an attacker replaying a copied cookie
    expect(await isAdmin()).toBe(false)
  })
  it('logout revokes the row, so a copied cookie is dead', async () => {
    useV2(); await startAdminSession()
    const copy = jar.map.get(COOKIE)!
    expect(await endAdminSession()).toBe('revoked')
    expect(store.sessions[0].revoked_reason).toBe('logout')
    jar.map.set(COOKIE, copy)
    expect(await isAdmin()).toBe(false)
  })
  it('logout still clears the browser cookie but reports failure when the revoke fails', async () => {
    useV2(); await startAdminSession()
    store.failing.add('revokeSession')
    expect(await endAdminSession()).toBe('revoke_failed')
    expect(jar.map.has(COOKIE)).toBe(false)
    const res = await logout()
    expect(res.status).toBe(200)          // nothing left to revoke: cookie already gone, no session found
  })
  it('sign-out-everywhere revokes every session, across independent devices', async () => {
    useV2()
    await startAdminSession(); const deviceA = jar.map.get(COOKIE)!
    await startAdminSession(); const deviceB = jar.map.get(COOKIE)!
    expect(store.sessions).toHaveLength(2)
    expect(await signOutEverywhere()).toBe(2)
    for (const c of [deviceA, deviceB]) { jar.map.set(COOKIE, c); expect(await isAdmin()).toBe(false) }
  })
  it('concurrent sign-ins create independent sessions; concurrent revokes keep the first reason', async () => {
    useV2()
    const [a, b] = await Promise.all([startAdminSession(), startAdminSession()])
    expect(a.id).not.toBe(b.id)
    await Promise.all([store.revokeSession(a.id!, 'first'), store.revokeSession(a.id!, 'second')])
    expect(store.sessions.find(s => s.id === a.id)!.revoked_reason).toBe('first')
    expect(store.sessions.find(s => s.id === b.id)!.revoked_at).toBeNull()
  })
  it('fails closed: a database error means signed out, and a sign-in is refused', async () => {
    useV2(); await startAdminSession()
    store.failing.add('findSession')
    expect(await isAdmin()).toBe(false)
    store.failing.clear(); store.failing.add('createSession')
    await expect(startAdminSession()).rejects.toThrow()
  })
  it('refreshes last_seen at most every five minutes', async () => {
    useV2(); await startAdminSession()
    const first = store.sessions[0].last_seen_at
    vi.setSystemTime(new Date(Date.now() + 60_000)); await getAdminSession()
    expect(store.sessions[0].last_seen_at).toBe(first)
    vi.setSystemTime(new Date(Date.now() + 6 * 60_000)); await getAdminSession()
    await Promise.resolve()
    expect(store.sessions[0].last_seen_at).not.toBe(first)
  })
})

describe('admin API authorization', () => {
  it('logout-all: 401 with no session', async () => {
    useV2()
    expect((await logoutAll()).status).toBe(401)
  })
  it('logout-all: 409 in legacy mode (cannot revoke), nothing pretended', async () => {
    await startAdminSession()
    const res = await logoutAll()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe('sessions_not_revocable')
  })
  it('logout-all: revokes everything in v2', async () => {
    useV2(); await startAdminSession(); await startAdminSession()
    const res = await logoutAll()
    expect(res.status).toBe(200)
    expect((await res.json()).revoked).toBe(2)
    expect(store.sessions.every(s => s.revoked_at)).toBe(true)
  })
  it('logout-all: 503 and no success claim when the database fails', async () => {
    useV2(); await startAdminSession()
    store.failing.add('revokeAllSessions')
    expect((await logoutAll()).status).toBe(503)
  })
})

describe('login route', () => {
  it('wrong password: 401, no session, no cookie', async () => {
    useV2()
    const res = await login(body({ password: 'nope' }) as any)
    expect(res.status).toBe(401)
    expect(store.sessions).toHaveLength(0)
    expect(jar.map.has(COOKIE)).toBe(false)
  })
  it('missing password: 400', async () => {
    expect((await login(body({}) as any)).status).toBe(400)
  })
  it('right password: 200 and a session (v2) or a signed cookie (legacy)', async () => {
    expect((await login(body({ password: 'correct horse' }) as any)).status).toBe(200)
    expect(await isAdmin()).toBe(true)
    jar.map.clear(); useV2()
    expect((await login(body({ password: 'correct horse' }) as any)).status).toBe(200)
    expect(store.sessions).toHaveLength(1)
    expect(await isAdmin()).toBe(true)
  })
  it('v2: a sign-in that cannot be recorded returns 503, not success', async () => {
    useV2(); store.failing.add('createSession')
    const res = await login(body({ password: 'correct horse' }) as any)
    expect(res.status).toBe(503)
    expect(jar.map.has(COOKIE)).toBe(false)
  })
})
