// lib/admin/login-throttle.ts
//
// Database-backed login rate limiting (admin_login_attempts, migration 063). An
// in-memory counter would reset on every serverless instance, so the count lives in
// the database and is shared by all of them.
//
// Method: insert a row for the attempt, then count the rows in the window. Because the
// insert comes first, parallel requests each see at least their own row, so a burst
// cannot all slip under the limit.
//
// Two buckets:
//   ip:<keyed hash>  8 attempts per 15 minutes from one client. Raw IPs are never stored.
//   global           60 attempts per 15 minutes in total, a backstop against a spread-out
//                    guessing run. A client already over its own limit is NOT added to the
//                    global count, so one noisy address cannot lock everyone else out.
//
// Attempts are counted whether or not the password was right, and a locked-out client is
// refused BEFORE the password is checked, so a lockout reveals nothing about the password.
// A correct sign-in clears that client's bucket. Any database error throws: the caller
// refuses the sign-in (fail closed).

import { adminStore } from './security-store'
import { hashWithSecret } from './auth'

export const LOGIN_LIMITS = {
  windowMs: 15 * 60 * 1000,
  perClient: 8,
  global: 60,
} as const

const GLOBAL_BUCKET = 'global'

/** Best available client address. x-vercel-forwarded-for is set by the platform and cannot be supplied by the caller on Vercel. */
export function clientAddress(h: Headers): string {
  const raw = h.get('x-vercel-forwarded-for') || h.get('x-real-ip') || h.get('x-forwarded-for') || ''
  return raw.split(',')[0].trim() || 'unknown'
}

export const clientHash = (address: string) => hashWithSecret('admin-client', address).slice(0, 32)

export type ThrottleResult = {
  allowed: boolean
  retryAfterSeconds: number
  /** The bucket to clear after a successful sign-in. */
  clientBucket: string
  ipHash: string
}

export async function registerLoginAttempt(h: Headers): Promise<ThrottleResult> {
  const store = adminStore()
  const ipHash = clientHash(clientAddress(h))
  const clientBucket = `ip:${ipHash}`
  const since = new Date(Date.now() - LOGIN_LIMITS.windowMs).toISOString()
  const retryAfterSeconds = Math.ceil(LOGIN_LIMITS.windowMs / 1000)

  await store.recordAttempt(clientBucket)
  if ((await store.countAttempts(clientBucket, since)) > LOGIN_LIMITS.perClient) {
    return { allowed: false, retryAfterSeconds, clientBucket, ipHash }
  }

  await store.recordAttempt(GLOBAL_BUCKET)
  if ((await store.countAttempts(GLOBAL_BUCKET, since)) > LOGIN_LIMITS.global) {
    return { allowed: false, retryAfterSeconds, clientBucket, ipHash }
  }

  return { allowed: true, retryAfterSeconds: 0, clientBucket, ipHash }
}

export async function clearClientAttempts(clientBucket: string): Promise<void> {
  await adminStore().clearAttempts(clientBucket)
}
