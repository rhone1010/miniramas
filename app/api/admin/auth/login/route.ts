// admin-auth-login-route.ts
// app/api/admin/auth/login/route.ts
//
// Single-password sign-in. With ADMIN_SECURITY_V2 (and migration 063 installed) the attempt is rate
// limited in the database BEFORE the password is checked (so a locked-out client learns nothing about
// the password; policy in lib/admin/login-throttle.ts), and a successful sign-in creates a revocable session.
// Without it, behavior is the original: a 500 ms delay on a wrong password, nothing more.

import { NextRequest, NextResponse } from 'next/server'
import { checkPassword, startAdminSession } from '@/lib/admin/auth'
import { securityV2Active } from '@/lib/admin/security-mode'
import { adminLoginMethods } from '@/lib/admin/login-methods'
import { registerLoginAttempt, recordLoginFailure, clearClientAttempts, clientAddress, clientHash } from '@/lib/admin/login-throttle'

export async function POST(req: NextRequest) {
  // Once Google sign-in is available the password is an emergency fallback, off unless ADMIN_PASSWORD_LOGIN=1.
  // Checked first: a disabled method learns nothing about the password and writes nothing.
  if (!(await adminLoginMethods()).password) {
    return NextResponse.json({ error: 'password_login_disabled' }, { status: 403 })
  }

  let body: { password?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const password = typeof body?.password === 'string' ? body.password : ''
  if (!password) {
    return NextResponse.json({ error: 'missing_password' }, { status: 400 })
  }

  let clientBucket: string | null = null
  let ipHash: string | null = null
  const v2 = await securityV2Active()
  if (v2) {
    try {
      const t = await registerLoginAttempt(req.headers)
      clientBucket = t.clientBucket
      ipHash = t.ipHash
      if (!t.allowed) {
        console.warn(`[admin/login] refused (${t.reason})`)
        return NextResponse.json(
          { error: 'too_many_attempts' },
          { status: 429, headers: { 'Retry-After': String(t.retryAfterSeconds) } },
        )
      }
    } catch (err) {
      // Cannot count attempts, so cannot safely allow them.
      console.error('[admin/login] throttle unavailable:', err instanceof Error ? err.message : err)
      return NextResponse.json({ error: 'throttle_unavailable' }, { status: 503 })
    }
  }

  if (!checkPassword(password)) {
    if (v2) await recordLoginFailure()
    await new Promise((r) => setTimeout(r, 500))
    return NextResponse.json({ error: 'invalid_password' }, { status: 401 })
  }

  try {
    await startAdminSession({
      ipHash: ipHash ?? clientHash(clientAddress(req.headers)),
      userAgent: req.headers.get('user-agent'),
    })
  } catch (err) {
    // v2 only: a sign-in that cannot be recorded does not succeed.
    console.error('[admin/login] could not start session:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'session_unavailable' }, { status: 503 })
  }

  if (clientBucket) {
    // A correct password resets this client's count. Failure to clear is harmless (it ages out).
    await clearClientAttempts(clientBucket).catch(() => {})
  }
  return NextResponse.json({ ok: true })
}
