// admin/auth.ts
// lib/admin/auth.ts
//
// Single-password admin gate. There is one admin (the operator), so no user table.
//
// TWO MODES, chosen by ADMIN_SECURITY_V2 (lib/admin/flags.ts):
//
//   legacy (default)  the cookie holds an HMAC-signed timestamp. Stateless, so it
//                     cannot be revoked: logout only clears the browser's copy and a
//                     stolen cookie works until it expires (7 days). Unchanged.
//
//   v2                the cookie holds a random 256-bit token. Only a keyed hash of
//                     it is stored (admin_sessions, migration 063). A session is valid
//                     only while its row exists, is not revoked and has not expired,
//                     so logout and sign-out-everywhere really end it. Any database
//                     error means "not signed in" (fail closed). A legacy cookie is
//                     NOT accepted in v2: it has no row, so it simply fails.

import { cookies } from 'next/headers'
import crypto from 'crypto'
import { securityV2Active } from './security-mode'
import { adminStore } from './security-store'

const COOKIE_NAME = 'minirama_admin'
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7
const COOKIE_MAX_AGE_MS = COOKIE_MAX_AGE_SECONDS * 1000
/** last_seen_at is refreshed at most this often, so a busy panel does not write on every request. */
const TOUCH_EVERY_MS = 5 * 60 * 1000
/** Sessions and attempts this long past expiry are deleted opportunistically at sign-in. */
const PRUNE_AFTER_MS = 30 * 24 * 60 * 60 * 1000

export type AdminSession = { id: string | null; mode: 'legacy' | 'v2' }

function getSecret(): string {
  const secret = process.env.ADMIN_COOKIE_SECRET
  if (!secret) throw new Error('ADMIN_COOKIE_SECRET is not set')
  return secret
}

function getPassword(): string {
  const pw = process.env.ADMIN_PASSWORD
  if (!pw) throw new Error('ADMIN_PASSWORD is not set')
  return pw
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', getSecret()).update(payload).digest('hex')
}

/** Keyed hash for anything stored about a session or a client (token, IP). Not reversible without the secret. */
export function hashWithSecret(purpose: string, value: string): string {
  return crypto.createHmac('sha256', getSecret()).update(`${purpose}:${value}`).digest('hex')
}

export const hashSessionToken = (token: string) => hashWithSecret('admin-session', token)

// ── legacy cookie ──────────────────────────────────────────

function buildToken(timestampMs: number): string {
  const payload = String(timestampMs)
  return `${payload}:${sign(payload)}`
}

function verifyToken(token: string): boolean {
  const parts = token.split(':')
  if (parts.length !== 2) return false
  const [payload, signature] = parts
  const expected = sign(payload)
  if (expected.length !== signature.length) return false
  let sigOk = false
  try {
    sigOk = crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'))
  } catch {
    return false
  }
  if (!sigOk) return false
  const ts = Number(payload)
  if (!Number.isFinite(ts)) return false
  const age = Date.now() - ts
  if (age < 0 || age > COOKIE_MAX_AGE_MS) return false
  return true
}

export function checkPassword(submitted: string): boolean {
  const expected = getPassword()
  const a = Buffer.from(submitted)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  try {
    return crypto.timingSafeEqual(a, b)
  } catch {
    return false
  }
}

async function writeCookie(value: string, maxAge: number) {
  const store = await cookies()
  store.set(COOKIE_NAME, value, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge,
    path:     '/',
  })
}

export async function setAdminCookie(): Promise<void> {
  await writeCookie(buildToken(Date.now()), COOKIE_MAX_AGE_SECONDS)
}

export async function clearAdminCookie(): Promise<void> {
  await writeCookie('', 0)
}

// ── sessions ───────────────────────────────────────────────

/**
 * Called after the password is verified. Legacy: sets the signed cookie. v2: creates a
 * session row and sets a random token. Throws if the database is unavailable in v2, so a
 * sign-in that cannot be recorded does not succeed.
 */
export async function startAdminSession(ctx: { ipHash?: string | null; userAgent?: string | null } = {}): Promise<AdminSession> {
  if (!(await securityV2Active())) {
    await setAdminCookie()
    return { id: null, mode: 'legacy' }
  }
  const store = adminStore()
  const token = crypto.randomBytes(32).toString('base64url')
  const { id } = await store.createSession({
    tokenHash: hashSessionToken(token),
    expiresAt: new Date(Date.now() + COOKIE_MAX_AGE_MS).toISOString(),
    ipHash: ctx.ipHash ?? null,
    userAgent: ctx.userAgent ? ctx.userAgent.slice(0, 200) : null,
  })
  await writeCookie(token, COOKIE_MAX_AGE_SECONDS)
  // Housekeeping must never block or fail a sign-in.
  store.prune(new Date(Date.now() - PRUNE_AFTER_MS).toISOString()).catch(() => {})
  return { id, mode: 'v2' }
}

/** The current session, or null. Never throws: any failure is "not signed in". */
export async function getAdminSession(): Promise<AdminSession | null> {
  try {
    const jar = await cookies()
    const value = jar.get(COOKIE_NAME)?.value
    if (!value) return null

    if (!(await securityV2Active())) return verifyToken(value) ? { id: null, mode: 'legacy' } : null

    const store = adminStore()
    const row = await store.findSession(hashSessionToken(value))
    if (!row) return null
    if (row.revoked_at) return null
    if (new Date(row.expires_at).getTime() <= Date.now()) return null

    if (Date.now() - new Date(row.last_seen_at).getTime() > TOUCH_EVERY_MS) {
      store.touchSession(row.id, new Date().toISOString()).catch(() => {})
    }
    return { id: row.id, mode: 'v2' }
  } catch (err) {
    console.error('[admin/auth] session check failed (treated as signed out):', err instanceof Error ? err.message : err)
    return null
  }
}

export async function isAdmin(): Promise<boolean> {
  return (await getAdminSession()) !== null
}

/** Ends the current session. In v2 the row is revoked, so the cookie is dead even if someone kept a copy. */
export async function endAdminSession(): Promise<'revoked' | 'cookie_only' | 'revoke_failed'> {
  let result: 'revoked' | 'cookie_only' | 'revoke_failed' = 'cookie_only'
  try {
    const session = await getAdminSession()
    if (session?.id) {
      await adminStore().revokeSession(session.id, 'logout')
      result = 'revoked'
    }
  } catch (err) {
    console.error('[admin/auth] revoke on logout failed:', err instanceof Error ? err.message : err)
    result = 'revoke_failed'
  }
  // The browser's copy is always cleared, even when the server-side revoke failed.
  await clearAdminCookie()
  return result
}

/**
 * Revokes every session, this one included. Returns the number revoked, or null in legacy
 * mode where a stateless cookie cannot be revoked (the only remedy there is rotating
 * ADMIN_COOKIE_SECRET). Throws if the database fails: the caller must not report success.
 */
export async function signOutEverywhere(): Promise<number | null> {
  if (!(await securityV2Active())) return null
  const n = await adminStore().revokeAllSessions('sign_out_everywhere')
  await clearAdminCookie()
  return n
}
