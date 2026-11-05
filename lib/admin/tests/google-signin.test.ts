import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// ── cookie jar standing in for next/headers (also records every write) ─────────────────────────
const jar = vi.hoisted(() => ({ map: new Map<string, string>(), writes: [] as string[] }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (jar.map.has(n) ? { value: jar.map.get(n)! } : undefined),
    getAll: () => [...jar.map].map(([name, value]) => ({ name, value })),
    set: (n: string, v: string, o?: { maxAge?: number }) => { jar.writes.push(n); if (o?.maxAge === 0 || v === '') jar.map.delete(n); else jar.map.set(n, v) },
  }),
  headers: async () => new Headers(),
}))

// ── mocked Supabase Auth (the real one is never contacted) ─────────────────────────────────────
const sb = vi.hoisted(() => ({
  exchange: vi.fn(), getUser: vi.fn(), signOut: vi.fn(), signInWithOAuth: vi.fn(),
  setAllCalls: [] as Array<unknown[]>,
}))
vi.mock('@supabase/ssr', () => ({
  createServerClient: (_u: string, _k: string, opts: { cookies: { setAll: (c: Array<{ name: string; value: string; options?: unknown }>) => void } }) => ({
    auth: {
      exchangeCodeForSession: sb.exchange,
      getUser: sb.getUser,
      signOut: async (a: unknown) => { opts.cookies.setAll([{ name: 'sb-x-auth-token', value: 'LEAK', options: {} }]); return sb.signOut(a) },
      signInWithOAuth: async (a: unknown) => { opts.cookies.setAll([{ name: 'sb-x-auth-token-code-verifier', value: 'v', options: {} }]); return sb.signInWithOAuth(a) },
    },
  }),
}))

import { GET as callback } from '../../../app/api/admin/auth/google/callback/route'
import { GET as start } from '../../../app/api/admin/auth/google/start/route'
import { POST as passwordLogin } from '../../../app/api/admin/auth/login/route'
import { POST as logout } from '../../../app/api/admin/auth/logout/route'
import { isAdmin, getAdminSession } from '../auth'
import { __setAdminStoreForTests } from '../security-store'
import { memoryAdminStore, type MemoryStore } from '../security-store.memory'
import { __resetSecurityModeForTests } from '../security-mode'
import { googleAllowlist, decideGoogleAdmin } from '../google-identity'
import { adminLoginMethods } from '../login-methods'
import { LOGIN_LIMITS } from '../login-throttle'

const ADMIN_SUB = '109876543210987654321'
const OTHER_SUB = '100000000000000000001'
const DAY = 24 * 60 * 60 * 1000
let store: MemoryStore

const googleUser = (sub: string, over: { email_verified?: unknown; provider?: string } = {}) => ({
  id: 'supabase-user', email: 'someone@example.com',
  identities: [{ provider: over.provider ?? 'google', id: sub, identity_data: { sub, email_verified: over.email_verified ?? true } }],
})
const signedIn = (user: unknown) => { sb.exchange.mockResolvedValue({ error: null, data: { session: { access_token: 'at' } } }); sb.getUser.mockResolvedValue({ data: { user } }) }
const cb = (qs = 'code=abc', headers: Record<string, string> = {}) => callback(new NextRequest(`https://litenco.com/api/admin/auth/google/callback?${qs}`, { headers }))
const where = (r: Response) => { const l = r.headers.get('location') ?? ''; return l.replace('https://litenco.com', '') }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-05T12:00:00Z'))
  process.env.ADMIN_COOKIE_SECRET = 'test-secret-not-real'
  process.env.ADMIN_PASSWORD = 'correct horse'
  process.env.ADMIN_SECURITY_V2 = '1'
  process.env.ADMIN_GOOGLE_SUBS = ADMIN_SUB
  delete process.env.ADMIN_PASSWORD_LOGIN
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-not-real'
  jar.map.clear(); jar.writes.length = 0
  sb.exchange.mockReset(); sb.getUser.mockReset(); sb.signOut.mockReset().mockResolvedValue({ error: null }); sb.signInWithOAuth.mockReset()
  __resetSecurityModeForTests()
  store = memoryAdminStore()
  __setAdminStoreForTests(store)
})
afterEach(() => {
  vi.useRealTimers(); __setAdminStoreForTests(null); __resetSecurityModeForTests()
  for (const k of ['ADMIN_SECURITY_V2', 'ADMIN_GOOGLE_SUBS', 'ADMIN_PASSWORD_LOGIN']) delete process.env[k]
})

describe('the allowlist decision (pure)', () => {
  it('parses commas and whitespace, and ignores anything that is not a numeric Google ID', () => {
    expect(googleAllowlist(`${ADMIN_SUB}, ${OTHER_SUB}\n  me@example.com  abc 12`)).toEqual([ADMIN_SUB, OTHER_SUB])
    expect(googleAllowlist('')).toEqual([])
    delete process.env.ADMIN_GOOGLE_SUBS
    expect(googleAllowlist()).toEqual([])
  })
  it('allows only a verified Google identity whose subject is listed', () => {
    expect(decideGoogleAdmin(googleUser(ADMIN_SUB), [ADMIN_SUB])).toEqual({ ok: true, sub: ADMIN_SUB })
  })
  it('refuses a verified Google account that is not listed (an ordinary customer)', () => {
    expect(decideGoogleAdmin(googleUser(OTHER_SUB), [ADMIN_SUB])).toMatchObject({ ok: false, reason: 'not_allowlisted' })
  })
  it('refuses an unverified Google email even if the subject is listed', () => {
    expect(decideGoogleAdmin(googleUser(ADMIN_SUB, { email_verified: false }), [ADMIN_SUB])).toMatchObject({ ok: false, reason: 'email_not_verified' })
    expect(decideGoogleAdmin(googleUser(ADMIN_SUB, { email_verified: 'true' }), [ADMIN_SUB])).toMatchObject({ ok: false, reason: 'email_not_verified' })
  })
  it('does not accept a non-Google identity, even one carrying a listed subject or the same email', () => {
    expect(decideGoogleAdmin(googleUser(ADMIN_SUB, { provider: 'email' }), [ADMIN_SUB])).toMatchObject({ ok: false, reason: 'no_google_identity' })
    expect(decideGoogleAdmin({ identities: [] }, [ADMIN_SUB])).toMatchObject({ ok: false })
    expect(decideGoogleAdmin(null, [ADMIN_SUB])).toMatchObject({ ok: false })
  })
  it('never authorizes by email: a listed-looking email on another subject is refused', () => {
    const u = { identities: [{ provider: 'google', identity_data: { sub: OTHER_SUB, email: 'owner@litenco.com', email_verified: true } }] }
    expect(decideGoogleAdmin(u as never, [ADMIN_SUB])).toMatchObject({ ok: false, reason: 'not_allowlisted' })
  })
})

describe('which sign-in methods are offered', () => {
  it('before the allowlist is set: password only, exactly as today', async () => {
    delete process.env.ADMIN_GOOGLE_SUBS
    expect(await adminLoginMethods()).toEqual({ google: false, password: true })
  })
  it('with the allowlist and secure sessions: Google only; password is off by default', async () => {
    expect(await adminLoginMethods()).toEqual({ google: true, password: false })
  })
  it('ADMIN_PASSWORD_LOGIN=1 turns the emergency fallback on (exact value only)', async () => {
    process.env.ADMIN_PASSWORD_LOGIN = '1'
    expect(await adminLoginMethods()).toEqual({ google: true, password: true })
    process.env.ADMIN_PASSWORD_LOGIN = 'true'
    expect(await adminLoginMethods()).toEqual({ google: true, password: false })
  })
  it('allowlist set but secure sessions off: Google is unavailable and the password stays on, so nobody is locked out', async () => {
    delete process.env.ADMIN_SECURITY_V2; __resetSecurityModeForTests()
    expect(await adminLoginMethods()).toEqual({ google: false, password: true })
  })
})

describe('Google sign-in callback', () => {
  it('an allowlisted, verified Google account gets a revocable Admin session and lands on /admin', async () => {
    signedIn(googleUser(ADMIN_SUB))
    const r = await cb()
    expect(where(r)).toBe('/admin')
    expect(store.sessions).toHaveLength(1)
    expect(await isAdmin()).toBe(true)
    expect(jar.map.get('minirama_admin')).toBeTruthy()
    expect(store.sessions[0].token_hash).not.toBe(jar.map.get('minirama_admin')) // only a keyed hash is stored
  })
  it('records the sign-in in the audit log with the session, no email, no token', async () => {
    signedIn(googleUser(ADMIN_SUB))
    await cb()
    const row = store.audit.find(a => a.action === 'auth.sign_in_google')!
    expect(row).toMatchObject({ outcome: 'recorded', target: ADMIN_SUB, session_id: store.sessions[0].id })
    expect(JSON.stringify(store.audit)).not.toMatch(/someone@example\.com|"at"|LEAK/)
  })
  it('never writes a Supabase session cookie, and ends the temporary Supabase session', async () => {
    jar.map.set('sb-x-auth-token', 'CUSTOMER-SESSION'); jar.map.set('sb-x-auth-token-code-verifier', 'v')
    signedIn(googleUser(ADMIN_SUB))
    await cb()
    expect(jar.map.get('sb-x-auth-token')).toBe('CUSTOMER-SESSION') // a customer session is untouched
    expect(jar.map.has('sb-x-auth-token-code-verifier')).toBe(false) // the one-time verifier is removed
    expect(jar.writes).not.toContain('LEAK')
    expect(sb.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
  it('an ordinary customer who signs in with Google is refused: no session, no cookie, a refusal is logged', async () => {
    signedIn(googleUser(OTHER_SUB))
    const r = await cb()
    expect(where(r)).toBe('/admin/login?error=not_authorized')
    expect(store.sessions).toHaveLength(0)
    expect(jar.map.has('minirama_admin')).toBe(false)
    expect(await isAdmin()).toBe(false)
    const row = store.audit.find(a => a.action === 'auth.sign_in_denied')!
    expect(row).toMatchObject({ outcome: 'recorded', after: { method: 'google', reason: 'not_allowlisted' } })
    expect(row.target).not.toContain(OTHER_SUB) // only a keyed hash prefix of the subject is kept
  })
  it('refuses an unverified Google email and a non-Google identity', async () => {
    signedIn(googleUser(ADMIN_SUB, { email_verified: false }))
    expect(where(await cb())).toBe('/admin/login?error=not_authorized')
    signedIn(googleUser(ADMIN_SUB, { provider: 'email' }))
    expect(where(await cb())).toBe('/admin/login?error=not_authorized')
    expect(store.sessions).toHaveLength(0)
  })
  it('a failed code exchange, a provider error and a missing code all end signed out', async () => {
    sb.exchange.mockResolvedValue({ error: { message: 'bad code' }, data: { session: null } })
    expect(where(await cb())).toBe('/admin/login?error=google_failed')
    expect(where(await cb('error=access_denied'))).toBe('/admin/login?error=google_cancelled')
    expect(where(await cb(''))).toBe('/admin/login?error=invalid_request')
    sb.exchange.mockRejectedValue(new Error('network'))
    expect(where(await cb())).toBe('/admin/login?error=google_failed')
    expect(store.sessions).toHaveLength(0)
  })
  it('is unavailable, and issues nothing, when the allowlist is empty or secure sessions are off', async () => {
    signedIn(googleUser(ADMIN_SUB))
    delete process.env.ADMIN_GOOGLE_SUBS
    expect(where(await cb())).toBe('/admin/login?error=google_unavailable')
    process.env.ADMIN_GOOGLE_SUBS = ADMIN_SUB; delete process.env.ADMIN_SECURITY_V2; __resetSecurityModeForTests()
    expect(where(await cb())).toBe('/admin/login?error=google_unavailable')
    expect(store.sessions).toHaveLength(0)
    expect(sb.exchange).not.toHaveBeenCalled()
  })
  it('a sign-in that cannot be audited is refused and its session is revoked (fail closed)', async () => {
    signedIn(googleUser(ADMIN_SUB))
    store.failing.add('insertAudit')
    const r = await cb()
    expect(where(r)).toBe('/admin/login?error=session_unavailable')
    expect(await isAdmin()).toBe(false)
    expect(store.sessions.every(s => s.revoked_at)).toBe(true)
  })
  it('is rate limited per client, counted before the Google exchange', async () => {
    signedIn(googleUser(OTHER_SUB))
    const h = { 'x-vercel-forwarded-for': '203.0.113.9' }
    const seen: string[] = []
    for (let i = 0; i < LOGIN_LIMITS.perClient + 2; i++) seen.push(where(await cb('code=abc', h)))
    expect(seen.slice(0, LOGIN_LIMITS.perClient).every(l => l === '/admin/login?error=not_authorized')).toBe(true)
    expect(seen.slice(LOGIN_LIMITS.perClient)).toEqual(['/admin/login?error=too_many_attempts', '/admin/login?error=too_many_attempts'])
    const exchangesBefore = sb.exchange.mock.calls.length
    await cb('code=abc', h)
    expect(sb.exchange.mock.calls.length).toBe(exchangesBefore) // a limited client never reaches Supabase
  })
  it('a password-guessing run does not block a Google sign-in from a new address', async () => {
    for (let i = 0; i < 60; i++) await store.recordAttempt('global')
    signedIn(googleUser(ADMIN_SUB))
    expect(where(await cb('code=abc', { 'x-vercel-forwarded-for': '198.51.100.7' }))).toBe('/admin')
  })
  it('a throttle failure refuses rather than allows', async () => {
    store.failing.add('recordAttempt')
    expect(where(await cb())).toBe('/admin/login?error=throttle_unavailable')
    expect(sb.exchange).not.toHaveBeenCalled()
  })
})

describe('Google-issued sessions: authorization, expiry, logout, revocation', () => {
  it('a Supabase customer cookie alone is never an Admin session', async () => {
    jar.map.set('sb-x-auth-token', 'CUSTOMER-SESSION')
    jar.map.set('sb-x-auth-token.0', 'CUSTOMER-SESSION')
    expect(await isAdmin()).toBe(false)
  })
  it('the session expires after 7 days', async () => {
    signedIn(googleUser(ADMIN_SUB)); await cb()
    expect(await isAdmin()).toBe(true)
    vi.setSystemTime(new Date(Date.now() + 6 * DAY)); expect(await isAdmin()).toBe(true)
    vi.setSystemTime(new Date(Date.now() + 2 * DAY)); expect(await isAdmin()).toBe(false)
  })
  it('logout revokes the session: the same cookie stops working', async () => {
    signedIn(googleUser(ADMIN_SUB)); await cb()
    const cookie = jar.map.get('minirama_admin')!
    const res = await logout()
    expect(await res.json()).toMatchObject({ ok: true, revoked: true })
    expect(await isAdmin()).toBe(false)
    jar.map.set('minirama_admin', cookie) // a copied cookie is dead too
    expect(await isAdmin()).toBe(false)
  })
  it('an administrator revoked in the database loses access immediately', async () => {
    signedIn(googleUser(ADMIN_SUB)); await cb()
    const s = await getAdminSession()
    await store.revokeSession(s!.id!, 'test')
    expect(await isAdmin()).toBe(false)
  })
})

describe('password fallback', () => {
  const login = (pw: string) => passwordLogin(new Request('http://x/api/admin/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: pw }) }) as never)
  it('is refused (403) and writes nothing while Google is available and the fallback is off', async () => {
    const r = await login('correct horse')
    expect(r.status).toBe(403)
    expect(await r.json()).toEqual({ error: 'password_login_disabled' })
    expect(store.attempts).toHaveLength(0)
    expect(store.sessions).toHaveLength(0)
  })
  it('works again, with its throttle and session, when ADMIN_PASSWORD_LOGIN=1', async () => {
    process.env.ADMIN_PASSWORD_LOGIN = '1'
    expect((await login('correct horse')).status).toBe(200)
    expect(store.sessions).toHaveLength(1)
  })
  it('works unchanged before Google is configured', async () => {
    delete process.env.ADMIN_GOOGLE_SUBS
    expect((await login('correct horse')).status).toBe(200)
  })
})

describe('start route', () => {
  const go = () => start(new NextRequest('https://litenco.com/api/admin/auth/google/start'))
  it('sends the browser to Google via Supabase and returns to the ADMIN callback, never the customer one', async () => {
    sb.signInWithOAuth.mockResolvedValue({ data: { url: 'https://accounts.google.test/auth?x=1' }, error: null })
    const r = await go()
    expect(r.headers.get('location')).toBe('https://accounts.google.test/auth?x=1')
    const arg = sb.signInWithOAuth.mock.calls[0][0]
    expect(arg.provider).toBe('google')
    expect(arg.options.redirectTo).toBe('https://litenco.com/api/admin/auth/google/callback')
    expect(arg.options.redirectTo).not.toContain('/auth/callback?')
  })
  it('is unavailable when Google sign-in is not configured, and never contacts Supabase', async () => {
    delete process.env.ADMIN_GOOGLE_SUBS
    expect(where(await go())).toBe('/admin/login?error=google_unavailable')
    expect(sb.signInWithOAuth).not.toHaveBeenCalled()
  })
  it('a Supabase failure returns to the login page', async () => {
    sb.signInWithOAuth.mockResolvedValue({ data: { url: null }, error: { message: 'x' } })
    expect(where(await go())).toBe('/admin/login?error=google_failed')
  })
})
