// lib/admin/signin-audit.ts
//
// Audit rows for Admin sign-in with Google (admin_audit_log, migration 063; no schema change:
// 'recorded' is an existing outcome and `action` is free text).
//
//   auth.sign_in_google   an allowlisted Google account was given an Admin session (session_id set).
//                         Written AFTER the session exists and BEFORE the response; if it cannot be
//                         written the caller revokes the session and refuses the sign-in.
//   auth.sign_in_denied   a Google account was refused (best effort; the refusal stands regardless).
//
// What is stored: the allowlisted subject ID for a success (the operator's own, already in the
// allowlist), and ONLY a keyed hash prefix of the subject for a refusal. Never an email address,
// token, code or cookie.

import { adminEnv } from './env'
import { hashWithSecret } from './auth'
import { adminStore } from './security-store'

export type DenyReason = 'no_google_identity' | 'email_not_verified' | 'not_allowlisted' | 'exchange_failed'

export const subjectTag = (sub: string) => hashWithSecret('admin-google-sub', sub).slice(0, 16)

export async function recordGoogleSignIn(input: { sessionId: string; sub: string; ipHash: string }): Promise<void> {
  await adminStore().insertAudit({
    session_id: input.sessionId,
    action: 'auth.sign_in_google',
    target: input.sub,
    before: null,
    after: { method: 'google' },
    env: adminEnv(),
    outcome: 'recorded',
    ip_hash: input.ipHash,
  })
}

export async function recordGoogleDenied(input: { reason: DenyReason; sub: string | null; ipHash: string }): Promise<void> {
  try {
    await adminStore().insertAudit({
      session_id: null,
      action: 'auth.sign_in_denied',
      target: input.sub ? subjectTag(input.sub) : null,
      before: null,
      after: { method: 'google', reason: input.reason },
      env: adminEnv(),
      outcome: 'recorded',
      ip_hash: input.ipHash,
    })
  } catch (err) {
    console.error('[admin/google] could not record the refusal:', err instanceof Error ? err.message : err)
  }
}
