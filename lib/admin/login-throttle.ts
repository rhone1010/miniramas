// lib/admin/login-throttle.ts
//
// Database-backed login rate limiting (admin_login_attempts, migration 063). An
// in-memory counter would reset on every serverless instance, so the count lives in
// the database and is shared by all of them.
//
// POLICY
//
//   Per client   8 attempts per 15 minutes from one client (a keyed hash of its address;
//                raw addresses are never stored). Every attempt counts, right or wrong.
//                The attempt is recorded BEFORE it is counted and BEFORE the password is
//                checked, so a burst cannot all slip under the limit and a locked-out client
//                learns nothing about the password (even the right one gets 429).
//
//   Distributed  60 FAILED passwords per 15 minutes across all clients. This is what stops
//                a guessing run spread over many addresses (each of which stays under its own
//                limit). Only failures count, so normal use never moves it. When it is reached:
//                  - a client the operator has signed in from before (an Admin session created
//                    from the same address hash within the last 30 days) is NOT refused here and
//                    keeps its own per-client limit, so an attack cannot lock the operator out
//                    of their usual device;
//                  - every other client is refused (429) until the window passes.
//                Net effect: guessing capacity is capped at 60 failures per 15 minutes in total
//                (5,760 a day), and a distributed attack can lock out only NEW addresses.
//
//   Recovery     wait 15 minutes, or in the SQL Editor:
//                  delete from public.admin_login_attempts where bucket = 'global';
//                (all buckets: delete from public.admin_login_attempts;). Signing in from a
//                previously used device also works during a lockout.
//
// A correct sign-in clears that client's own bucket. Any database error throws: the caller
// refuses the sign-in (fail closed).

import { adminStore } from './security-store'
import { hashWithSecret } from './auth'

export const LOGIN_LIMITS = {
  windowMs: 15 * 60 * 1000,
  /** All attempts from one client in the window. */
  perClient: 8,
  /** Failed passwords across all clients in the window. */
  globalFailures: 60,
  /** How far back an Admin session from the same client makes it a known client. */
  knownClientMs: 30 * 24 * 60 * 60 * 1000,
} as const

export const GLOBAL_FAILURE_BUCKET = 'global'

/** Best available client address. x-vercel-forwarded-for is set by the platform and cannot be supplied by the caller on Vercel. */
export function clientAddress(h: Headers): string {
  const raw = h.get('x-vercel-forwarded-for') || h.get('x-real-ip') || h.get('x-forwarded-for') || ''
  return raw.split(',')[0].trim() || 'unknown'
}

export const clientHash = (address: string) => hashWithSecret('admin-client', address).slice(0, 32)

export type ThrottleResult = {
  allowed: boolean
  retryAfterSeconds: number
  /** Which limit refused it, for logs: never shown to the caller. */
  reason: 'client_limit' | 'distributed_limit' | null
  /** The bucket to clear after a successful sign-in. */
  clientBucket: string
  ipHash: string
}

/**
 * `distributed: false` is for Google sign-in: there is no secret to guess, so the password-guessing global limit
 * does not apply to it (and a password attack must not block a Google sign-in). The per-client limit always applies.
 */
export async function registerLoginAttempt(h: Headers, opts: { distributed?: boolean } = {}): Promise<ThrottleResult> {
  const store = adminStore()
  const ipHash = clientHash(clientAddress(h))
  const clientBucket = `ip:${ipHash}`
  const now = Date.now()
  const since = new Date(now - LOGIN_LIMITS.windowMs).toISOString()
  const retryAfterSeconds = Math.ceil(LOGIN_LIMITS.windowMs / 1000)

  await store.recordAttempt(clientBucket)
  if ((await store.countAttempts(clientBucket, since)) > LOGIN_LIMITS.perClient) {
    return { allowed: false, retryAfterSeconds, reason: 'client_limit', clientBucket, ipHash }
  }

  if (opts.distributed !== false && (await store.countAttempts(GLOBAL_FAILURE_BUCKET, since)) >= LOGIN_LIMITS.globalFailures) {
    const known = await store.hasRecentSessionFromClient(ipHash, new Date(now - LOGIN_LIMITS.knownClientMs).toISOString())
    if (!known) return { allowed: false, retryAfterSeconds, reason: 'distributed_limit', clientBucket, ipHash }
  }

  return { allowed: true, retryAfterSeconds: 0, reason: null, clientBucket, ipHash }
}

/** Call after a WRONG password. Feeds the distributed limit. Never throws: the caller is already answering 401. */
export async function recordLoginFailure(): Promise<void> {
  try {
    await adminStore().recordAttempt(GLOBAL_FAILURE_BUCKET)
  } catch (err) {
    console.error('[admin/login] could not record failure:', err instanceof Error ? err.message : err)
  }
}

export async function clearClientAttempts(clientBucket: string): Promise<void> {
  await adminStore().clearAttempts(clientBucket)
}
