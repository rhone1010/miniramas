// lib/admin/audit.ts
//
// Audit trail for administrative changes (admin_audit_log, migration 063).
//
// Order of events for a settings change, with ADMIN_SECURITY_V2 on:
//   1. the 'requested' row is written FIRST (who: the session id, what: action and
//      target, before and after values of the settings fields, which environment);
//   2. only then is the change applied;
//   3. if the change fails, a 'failed' row pointing at the first is added (best effort).
// If step 1 cannot be written the change is REFUSED. An unaudited change is worse than a
// refused one, and the caller answers 503 audit_unavailable.
// A 'requested' row with no 'failed' follow-up is a change that went through.
//
// Only settings fields are recorded: never passwords, tokens, cookies or provider keys.
//
// With the flag off (the default) nothing is written, so the code can ship before the
// migration is applied.

import { securityV2Active } from './security-mode'
import { adminEnv } from './env'
import { getAdminSession } from './auth'
import { adminStore } from './security-store'

export class AuditUnavailableError extends Error {
  constructor(cause?: unknown) {
    super(`admin audit unavailable: ${cause instanceof Error ? cause.message : String(cause ?? '')}`)
    this.name = 'AuditUnavailableError'
  }
}

export type AuditInput = { action: string; target: string | null; before: unknown; after: unknown }
export type AuditHandle = { id: string | null; sessionId: string | null }

export async function beginAudit(input: AuditInput): Promise<AuditHandle> {
  if (!(await securityV2Active())) return { id: null, sessionId: null }
  try {
    const session = await getAdminSession()
    const { id } = await adminStore().insertAudit({
      session_id: session?.id ?? null,
      action: input.action,
      target: input.target,
      before: input.before ?? null,
      after: input.after ?? null,
      env: adminEnv(),
      outcome: 'requested',
    })
    return { id, sessionId: session?.id ?? null }
  } catch (err) {
    console.error('[admin/audit] could not record; refusing the change:', err instanceof Error ? err.message : err)
    throw new AuditUnavailableError(err)
  }
}

/** Best effort: a failure to record a failure must not mask the original error. */
export async function markAuditFailed(handle: AuditHandle, input: AuditInput, reason: string): Promise<void> {
  if (!handle.id) return
  try {
    await adminStore().insertAudit({
      session_id: handle.sessionId,
      action: input.action,
      target: input.target,
      before: input.before ?? null,
      after: { error: reason.slice(0, 200) },
      env: adminEnv(),
      outcome: 'failed',
      ref_id: handle.id,
    })
  } catch (err) {
    console.error('[admin/audit] could not record failure row:', err instanceof Error ? err.message : err)
  }
}

/** Best effort: records what a consequential action led to (for example the print order an approval placed). */
export async function recordAuditOutcome(handle: AuditHandle, input: AuditInput, after: unknown): Promise<void> {
  if (!handle.id) return
  try {
    await adminStore().insertAudit({
      session_id: handle.sessionId,
      action: input.action,
      target: input.target,
      before: null,
      after: after ?? null,
      env: adminEnv(),
      outcome: 'recorded',
      ref_id: handle.id,
    })
  } catch (err) {
    console.error('[admin/audit] could not record outcome row:', err instanceof Error ? err.message : err)
  }
}
