// app/api/admin/auth/google/start/route.ts
//
// Begins "Sign in with Google" for the Admin, using the existing Supabase Auth Google provider
// (no second auth system). The browser is sent to Google via Supabase; Google returns to
// /api/admin/auth/google/callback, NOT to the customer /auth/callback, so a customer sign-in and an
// Admin sign-in can never be confused with each other.
//
// Only the PKCE code-verifier cookie is written here. No session exists until the callback has checked
// the Google account against ADMIN_GOOGLE_SUBS.

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { adminLoginMethods } from '@/lib/admin/login-methods'
import { ADMIN_LOGIN } from '@/lib/admin/paths'

const CALLBACK_PATH = '/api/admin/auth/google/callback'

const toLogin = (req: NextRequest, error: string) => NextResponse.redirect(new URL(`${ADMIN_LOGIN}?error=${error}`, req.url))

export async function GET(req: NextRequest) {
  if (!(await adminLoginMethods()).google) return toLogin(req, 'google_unavailable')

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return toLogin(req, 'server_misconfigured')

  const store = await cookies()
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (toSet) => { for (const c of toSet) store.set(c.name, c.value, c.options) },
    },
  })

  // Return to the host the operator started on, so the code-verifier cookie (host-only) is sent back.
  const origin = new URL(req.url).origin
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}${CALLBACK_PATH}`, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  })
  if (error || !data?.url) {
    console.error('[admin/google] start failed:', error?.message)
    return toLogin(req, 'google_failed')
  }
  return NextResponse.redirect(data.url)
}
