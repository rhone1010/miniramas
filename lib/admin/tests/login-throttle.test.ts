import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const jar = vi.hoisted(() => ({ map: new Map<string, string>() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (jar.map.has(n) ? { value: jar.map.get(n)! } : undefined),
    set: (n: string, v: string, o?: { maxAge?: number }) => { if (o?.maxAge === 0 || v === '') jar.map.delete(n); else jar.map.set(n, v) },
  }),
}))

import { POST as login } from '../../../app/api/admin/auth/login/route'
import { LOGIN_LIMITS, clientAddress } from '../login-throttle'
import { isAdmin } from '../auth'
import { __setAdminStoreForTests } from '../security-store'
import { memoryAdminStore, type MemoryStore } from '../security-store.memory'

let store: MemoryStore
const MIN = 60_000

beforeEach(() => {
  // The route waits 500 ms after a wrong password; skip the wait so the suite stays fast.
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => { fn(); return 0 }) as any)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-04T12:00:00Z'))
  process.env.ADMIN_COOKIE_SECRET = 'test-secret-not-real'
  process.env.ADMIN_PASSWORD = 'correct horse'
  process.env.ADMIN_SECURITY_V2 = '1'
  jar.map.clear()
  store = memoryAdminStore()
  __setAdminStoreForTests(store)
})
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); __setAdminStoreForTests(null); delete process.env.ADMIN_SECURITY_V2 })

// Each call is its own Request, as separate serverless invocations would be.
const attempt = (password: string, ip = '203.0.113.7') =>
  login(new Request('http://x/api/admin/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-vercel-forwarded-for': ip }, body: JSON.stringify({ password }),
  }) as any)

const wrong = (ip?: string) => attempt('wrong', ip)

describe('login rate limiting', () => {
  it('allows the limit, then returns 429 with Retry-After across independent requests', async () => {
    for (let i = 0; i < LOGIN_LIMITS.perClient; i++) expect((await wrong()).status).toBe(401)
    const blocked = await wrong()
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get('Retry-After')).toBe(String(LOGIN_LIMITS.windowMs / 1000))
  })

  it('refuses even the CORRECT password while locked out, without checking it', async () => {
    for (let i = 0; i < LOGIN_LIMITS.perClient; i++) await wrong()
    const res = await attempt('correct horse')
    expect(res.status).toBe(429)
    expect(await isAdmin()).toBe(false)
    expect(store.sessions).toHaveLength(0)
  })

  it('counts per client: another address is unaffected', async () => {
    for (let i = 0; i < LOGIN_LIMITS.perClient + 1; i++) await wrong('198.51.100.1')
    expect((await wrong('198.51.100.1')).status).toBe(429)
    expect((await attempt('correct horse', '198.51.100.2')).status).toBe(200)
  })

  it('lets the client back in once the window has passed', async () => {
    for (let i = 0; i < LOGIN_LIMITS.perClient + 1; i++) await wrong()
    expect((await attempt('correct horse')).status).toBe(429)
    vi.setSystemTime(new Date(Date.now() + 16 * MIN))
    expect((await attempt('correct horse')).status).toBe(200)
  })

  it('a correct sign-in clears that client\'s count', async () => {
    for (let i = 0; i < LOGIN_LIMITS.perClient - 1; i++) await wrong()
    expect((await attempt('correct horse')).status).toBe(200)
    expect(store.attempts.filter(a => a.bucket.startsWith('ip:'))).toHaveLength(0)
  })

  it('a simultaneous burst can never get more than the limit through (it errs toward refusing)', async () => {
    const results = await Promise.all(Array.from({ length: LOGIN_LIMITS.perClient + 4 }, () => wrong()))
    const through = results.filter(r => r.status !== 429).length
    expect(through).toBeLessThanOrEqual(LOGIN_LIMITS.perClient)
    expect(results.filter(r => r.status === 429).length).toBeGreaterThanOrEqual(4)
  })

  it('stores a keyed hash of the address, never the address', async () => {
    await wrong('203.0.113.99')
    expect(JSON.stringify(store.attempts)).not.toContain('203.0.113.99')
    expect(store.attempts.some(a => /^ip:[0-9a-f]{32}$/.test(a.bucket))).toBe(true)
  })

  it('only FAILED passwords feed the distributed limit; refused and successful attempts do not', async () => {
    for (let i = 0; i < LOGIN_LIMITS.perClient + 5; i++) await wrong()
    expect(store.attempts.filter(a => a.bucket === 'global')).toHaveLength(LOGIN_LIMITS.perClient)   // the 8 real failures, not the 5 refused
    for (let i = 0; i < 20; i++) expect((await attempt('correct horse', `192.0.2.${i + 1}`)).status).toBe(200)
    expect(store.attempts.filter(a => a.bucket === 'global')).toHaveLength(LOGIN_LIMITS.perClient)   // 20 good sign-ins added nothing
  })

  describe('distributed guessing policy', () => {
    const seedFailures = (n: number) => { for (let i = 0; i < n; i++) store.attempts.push({ bucket: 'global', created_at: new Date().toISOString() }) }

    it('a guessing run spread over many addresses is capped at the global limit', async () => {
      let refused = 0
      for (let i = 0; i < LOGIN_LIMITS.globalFailures + 15; i++) {
        const res = await wrong(`198.18.${Math.floor(i / 200)}.${(i % 200) + 1}`)    // every attempt from a different address
        if (res.status === 429) refused++
      }
      expect(refused).toBe(15)
      expect(store.attempts.filter(a => a.bucket === 'global')).toHaveLength(LOGIN_LIMITS.globalFailures)
    })

    it('at the limit, an unknown address is refused even with the CORRECT password, without the password being checked', async () => {
      seedFailures(LOGIN_LIMITS.globalFailures)
      const res = await attempt('correct horse', '192.0.2.200')
      expect(res.status).toBe(429)
      expect(store.sessions).toHaveLength(0)
      expect(store.attempts.filter(a => a.bucket === 'global')).toHaveLength(LOGIN_LIMITS.globalFailures)
    })

    it('at the limit, an address the operator signed in from before still gets in: an attack cannot lock them out of their usual device', async () => {
      expect((await attempt('correct horse', '203.0.113.50')).status).toBe(200)     // earlier sign-in from this address
      jar.map.clear()
      seedFailures(LOGIN_LIMITS.globalFailures + 40)
      expect((await attempt('correct horse', '203.0.113.50')).status).toBe(200)
      expect((await attempt('correct horse', '203.0.113.51')).status).toBe(429)     // a different, unknown address is not
    })

    it('a known address is still bound by its own per-client limit', async () => {
      await attempt('correct horse', '203.0.113.60'); jar.map.clear()
      seedFailures(LOGIN_LIMITS.globalFailures)
      for (let i = 0; i < LOGIN_LIMITS.perClient; i++) await wrong('203.0.113.60')
      expect((await attempt('correct horse', '203.0.113.60')).status).toBe(429)
    })

    it('"known" fades: a sign-in older than 30 days no longer exempts an address', async () => {
      await attempt('correct horse', '203.0.113.70'); jar.map.clear()
      vi.setSystemTime(new Date(Date.now() + 31 * 24 * 60 * 60 * 1000))      // 31 days
      seedFailures(LOGIN_LIMITS.globalFailures)
      expect((await attempt('correct horse', '203.0.113.70')).status).toBe(429)
    })

    it('recovers by itself when the window passes, and by the documented delete', async () => {
      seedFailures(LOGIN_LIMITS.globalFailures)
      expect((await attempt('correct horse', '192.0.2.201')).status).toBe(429)
      vi.setSystemTime(new Date(Date.now() + 16 * MIN))
      expect((await attempt('correct horse', '192.0.2.201')).status).toBe(200)
      jar.map.clear(); seedFailures(LOGIN_LIMITS.globalFailures)
      expect((await attempt('correct horse', '192.0.2.202')).status).toBe(429)
      store.attempts = store.attempts.filter(a => a.bucket !== 'global')               // delete ... where bucket = 'global'
      expect((await attempt('correct horse', '192.0.2.202')).status).toBe(200)
    })

    it('fails closed if the known-client lookup fails at the limit', async () => {
      seedFailures(LOGIN_LIMITS.globalFailures)
      store.failing.add('hasRecentSessionFromClient')
      expect((await attempt('correct horse', '192.0.2.203')).status).toBe(503)
    })
  })

  it('fails closed when attempts cannot be counted', async () => {
    store.failing.add('countAttempts')
    const res = await attempt('correct horse')
    expect(res.status).toBe(503)
    expect(await isAdmin()).toBe(false)
  })

  it('legacy mode does not touch the database at all', async () => {
    delete process.env.ADMIN_SECURITY_V2
    store.failing.add('recordAttempt'); store.failing.add('countAttempts')
    expect((await attempt('correct horse')).status).toBe(200)
    expect(store.attempts).toHaveLength(0)
  })
})

describe('client address', () => {
  it('prefers the platform header, then x-real-ip, then the first x-forwarded-for entry', () => {
    expect(clientAddress(new Headers({ 'x-vercel-forwarded-for': '1.1.1.1', 'x-forwarded-for': '9.9.9.9' }))).toBe('1.1.1.1')
    expect(clientAddress(new Headers({ 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '9.9.9.9' }))).toBe('2.2.2.2')
    expect(clientAddress(new Headers({ 'x-forwarded-for': '3.3.3.3, 4.4.4.4' }))).toBe('3.3.3.3')
    expect(clientAddress(new Headers())).toBe('unknown')
  })
})
