// lib/admin/login-methods.ts
//
// Which sign-in methods the Admin offers right now. Decided on the server; the login page and
// both sign-in routes read this one function so they cannot disagree.
//
//   google    Available only when an allowlist is configured (ADMIN_GOOGLE_SUBS) AND secure sessions
//             are active (ADMIN_SECURITY_V2 with migration 063). Google sign-in always creates a
//             revocable, database-backed session; it never falls back to the stateless legacy cookie.
//
//   password  Emergency fallback, OFF by default once Google is available. It is on when:
//               - ADMIN_PASSWORD_LOGIN=1 (set deliberately, server-side), or
//               - Google is NOT available (so a half-configured deployment can never lock everyone out).
//             Before ADMIN_GOOGLE_SUBS is set, behavior is exactly what it was.

import { googleSignInConfigured } from './google-identity'
import { securityV2Active } from './security-mode'

export type LoginMethods = { google: boolean; password: boolean }

export async function adminLoginMethods(): Promise<LoginMethods> {
  const google = googleSignInConfigured() && (await securityV2Active())
  const password = process.env.ADMIN_PASSWORD_LOGIN === '1' || !google
  return { google, password }
}
