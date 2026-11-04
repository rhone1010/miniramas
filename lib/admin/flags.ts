// lib/admin/flags.ts
//
// ADMIN_SECURITY_V2 switches the Admin from the original stateless cookie to
// database-backed sessions, database-backed login throttling and a required
// settings audit trail. It exists so the code can ship BEFORE migration 063 is
// applied without changing behavior: unset (the default) means the original
// behavior exactly.
//
// Turn it on only after 063 is applied to the database the deployment uses.
// Read at call time, not import time, so a changed environment variable and the
// tests both take effect without a reload.

export function securityV2Enabled(): boolean {
  return process.env.ADMIN_SECURITY_V2 === '1'
}
