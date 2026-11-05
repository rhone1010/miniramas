// app/api/admin/auth/google/callback/route.ts
//
// Finishes Admin sign-in with Google. Order matters:
//
//   1. Google sign-in must be available (allowlist configured AND secure sessions active).
//   2. Rate limit: every attempt is counted per client BEFORE anything else (lib/admin/login-throttle.ts).
//   3. Exchange the one-time code with Supabase, using a cookie jar that is READ-ONLY here: this route never
//      writes a Supabase session cookie, so it cannot sign a customer in or replace a customer's session.
//   4. Validate the user with Supabase (auth.getUser, not a cookie read) and decide from the GOOGLE identity:
//      verified by Google, and its subject ID on ADMIN_GOOGLE_SUBS. Email address and domain never authorize.
//   5. Revoke the temporary Supabase session either way; the Admin does not depend on it.
//   6. Allowed: create the revocable Admin session (same table, cookie, expiry and logout as before), then record
//      the audit row; if that cannot be recorded the session is revoked and the sign-in refused.
//      Refused: audit (best effort) and send back to the login page with a generic reason.
//
// Any unexpected failure ends at the login page signed out. The reason shown is deliberately generic.

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { adminLoginMethods } from '@/lib/admin/login-methods'
import { decideGoogleAdmin } from '@/lib/admin/google-identity'
import { registerLoginAttempt, clearClientAttempts } from '@/lib/admin/login-throttle'
import { startAdminSession, clearAdminCookie } from '@/lib/admin/auth'
import { adminStore } from '@/lib/admin/security-store'
import { recordGoogleSignIn, recordGoogleDenied } from '@/lib/admin/signin-audit'
import { ADMIN_HOME, ADMIN_LOGIN } from '@/lib/admin/paths'

const toLogin = (req: NextRequest, error: string) => NextResponse.redirect(new URL(`${ADMIN_LOGIN}?error=${error}`, req.url))

export async function GET(req: NextRequest) {
  if (!(await adminLoginMethods()).google) return toLogin(req, 'google_unavailable')

  let ipHash: string
  let clientBucket: string
  try {
    const t = await registerLoginAttempt(req.headers, { distributed: false })
    ipHash = t.ipHash
    clientBucket = t.clientBucket
    if (!t.allowed) {
      console.warn(`[admin/google] refused (${t.reason})`)
      return toLogin(req, 'too_many_attempts')
    }
  } catch (err) {
    console.error('[admin/google] throttle unavailable:', err instanceof Error ? err.message : err)
    return toLogin(req, 'throttle_unavailable')
  }

  const params = new URL(req.url).searchParams
  if (params.get('error')) return toLogin(req, 'google_cancelled')
  const code = params.get('code')
  if (!code) return toLogin(req, 'invalid_request')

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return toLogin(req, 'server_misconfigured')

  const store = await cookies()
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: () => { /* deliberately empty: no Supabase session cookie is ever written by the Admin flow */ },
    },
  })

  // The one-time PKCE verifier has done its job (or the attempt failed); never leave it behind.
  const dropVerifier = () => { for (const c of store.getAll()) if (c.name.endsWith('-code-verifier')) store.set(c.name, '', { maxAge: 0, path: '/' }) }

  let user: Awaited<ReturnType<typeof supabase.auth.getUser>>['data']['user'] = null
  try {
    const ex = await supabase.auth.exchangeCodeForSession(code)
    if (ex.error || !ex.data?.session) {
      dropVerifier()
      await recordGoogleDenied({ reason: 'exchange_failed', sub: null, ipHash })
      return toLogin(req, 'google_failed')
    }
    const got = await supabase.auth.getUser(ex.data.session.access_token)
    user = got.data?.user ?? null
  } catch (err) {
    console.error('[admin/google] exchange failed:', err instanceof Error ? err.message : err)
    dropVerifier()
    return toLogin(req, 'google_failed')
  }
  dropVerifier()
  // The temporary Supabase session is not needed again: end it at Supabase so no refresh token outlives this request.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})

  const decision = decideGoogleAdmin(user)
  if (!decision.ok) {
    await recordGoogleDenied({ reason: decision.reason, sub: decision.sub, ipHash })
    return toLogin(req, 'not_authorized')
  }

  let sessionId: string | null = null
  try {
    const s = await startAdminSession({ ipHash, userAgent: req.headers.get('user-agent') })
    sessionId = s.id
    if (!sessionId) throw new Error('secure sessions are not active') // v2 was checked above; never fall back to the legacy cookie
    await recordGoogleSignIn({ sessionId, sub: decision.sub, ipHash })
  } catch (err) {
    console.error('[admin/google] could not complete sign-in:', err instanceof Error ? err.message : err)
    if (sessionId) await adminStore().revokeSession(sessionId, 'signin_not_recorded').catch(() => {})
    await clearAdminCookie().catch(() => {})
    return toLogin(req, 'session_unavailable')
  }

  await clearClientAttempts(clientBucket).catch(() => {})
  return NextResponse.redirect(new URL(ADMIN_HOME, req.url))
}
