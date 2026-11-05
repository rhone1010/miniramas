// lib/admin/google-identity.ts
//
// Who may open the Admin with Google, decided on the server from the Google subject ID ("sub").
//
// WHY THE SUBJECT ID: an email address can change hands, be re-created, or be claimed on a lookalike
// account; the Google "sub" is the stable, never-reused identifier of one Google account. Nothing
// here ever authorizes by email, by email domain, or by "is a LITEN customer".
//
// ADMIN_GOOGLE_SUBS  comma- or whitespace-separated list of Google subject IDs (numeric strings).
//                    Empty or unset = Google sign-in is not configured (see login-methods.ts).
//
// Pure functions: no Supabase client, no cookies, so they are tested directly.

/** Parsed allowlist. Entries that are not plain numeric Google IDs are ignored, never guessed at. */
export function googleAllowlist(raw: string | undefined = process.env.ADMIN_GOOGLE_SUBS): string[] {
  return (raw ?? '')
    .split(/[\s,]+/)
    .map(s => s.trim())
    .filter(s => /^\d{5,32}$/.test(s))
}

export const googleSignInConfigured = (): boolean => googleAllowlist().length > 0

/** The slice of a Supabase Auth user this decision reads. Kept structural so tests need no SDK. */
export type SupabaseUserLike = {
  identities?: Array<{
    provider?: string
    id?: string
    identity_data?: { sub?: unknown; email_verified?: unknown } | null
  }> | null
}

export type GoogleDecision =
  | { ok: true; sub: string }
  | { ok: false; reason: 'no_google_identity' | 'email_not_verified' | 'not_allowlisted'; sub: string | null }

/**
 * Decides from a user Supabase has already validated (auth.getUser, not a cookie read).
 *  - the user must have a GOOGLE identity (an email/magic-link identity with the same address is not one);
 *  - Google must say the email is verified;
 *  - that identity's subject must be on the allowlist.
 * Any customer who signs in with Google gets a Supabase user too; only an allowlisted subject becomes Admin.
 */
export function decideGoogleAdmin(user: SupabaseUserLike | null | undefined, allow: string[] = googleAllowlist()): GoogleDecision {
  const google = user?.identities?.find(i => i.provider === 'google')
  const sub = typeof google?.identity_data?.sub === 'string' ? google.identity_data.sub : null
  if (!google || !sub) return { ok: false, reason: 'no_google_identity', sub: null }
  if (google.identity_data?.email_verified !== true) return { ok: false, reason: 'email_not_verified', sub }
  if (!allow.includes(sub)) return { ok: false, reason: 'not_allowlisted', sub }
  return { ok: true, sub }
}
