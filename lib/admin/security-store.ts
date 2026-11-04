// lib/admin/security-store.ts
//
// Persistence for the Admin security tables (migration 063): login attempts,
// revocable sessions, and the settings audit log. Server only; reaches Postgres
// with the service key and nothing else.
//
// Every method throws on a database error. Callers decide what that means:
// session validation and the rate limiter fail CLOSED (no session, no login),
// the audit trail refuses the change it could not record.
//
// The store is an interface so the logic above it is tested against an in-memory
// implementation (security-store.memory.ts) and never against a real database.

import { supabaseAdmin } from '@/lib/supabase'

export type SessionRow = {
  id: string
  token_hash: string
  created_at: string
  last_seen_at: string
  expires_at: string
  revoked_at: string | null
  revoked_reason: string | null
}

export type AuditEntry = {
  session_id: string | null
  action: string
  target: string | null
  before: unknown
  after: unknown
  env: string
  outcome: 'requested' | 'failed' | 'recorded'
  ref_id?: string | null
  ip_hash?: string | null
}

export interface AdminSecurityStore {
  recordAttempt(bucket: string): Promise<void>
  countAttempts(bucket: string, sinceIso: string): Promise<number>
  clearAttempts(bucket: string): Promise<void>
  createSession(input: { tokenHash: string; expiresAt: string; ipHash: string | null; userAgent: string | null }): Promise<{ id: string }>
  findSession(tokenHash: string): Promise<SessionRow | null>
  touchSession(id: string, atIso: string): Promise<void>
  revokeSession(id: string, reason: string): Promise<void>
  /** Revokes every session that is not already revoked. Returns how many. */
  revokeAllSessions(reason: string): Promise<number>
  /** Deletes attempts and sessions that are long dead. Best effort housekeeping. */
  prune(beforeIso: string): Promise<void>
  insertAudit(entry: AuditEntry): Promise<{ id: string }>
}

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T | null {
  if (res.error) throw new Error(`[admin-security] ${what}: ${res.error.message}`)
  return res.data
}

export const supabaseAdminStore: AdminSecurityStore = {
  async recordAttempt(bucket) {
    must(await supabaseAdmin.from('admin_login_attempts').insert({ bucket }), 'recordAttempt')
  },

  async countAttempts(bucket, sinceIso) {
    const res = await supabaseAdmin
      .from('admin_login_attempts').select('id', { count: 'exact', head: true })
      .eq('bucket', bucket).gte('created_at', sinceIso)
    if (res.error) throw new Error(`[admin-security] countAttempts: ${res.error.message}`)
    return res.count ?? 0
  },

  async clearAttempts(bucket) {
    must(await supabaseAdmin.from('admin_login_attempts').delete().eq('bucket', bucket), 'clearAttempts')
  },

  async createSession({ tokenHash, expiresAt, ipHash, userAgent }) {
    const res = await supabaseAdmin
      .from('admin_sessions')
      .insert({ token_hash: tokenHash, expires_at: expiresAt, ip_hash: ipHash, user_agent: userAgent })
      .select('id').single()
    const row = must(res, 'createSession')
    if (!row) throw new Error('[admin-security] createSession: no row returned')
    return { id: (row as { id: string }).id }
  },

  async findSession(tokenHash) {
    const res = await supabaseAdmin
      .from('admin_sessions')
      .select('id, token_hash, created_at, last_seen_at, expires_at, revoked_at, revoked_reason')
      .eq('token_hash', tokenHash).maybeSingle()
    return (must(res, 'findSession') as SessionRow | null) ?? null
  },

  async touchSession(id, atIso) {
    must(await supabaseAdmin.from('admin_sessions').update({ last_seen_at: atIso }).eq('id', id).is('revoked_at', null), 'touchSession')
  },

  async revokeSession(id, reason) {
    // is('revoked_at', null) keeps the first revocation's time and reason when two requests race.
    must(await supabaseAdmin.from('admin_sessions')
      .update({ revoked_at: new Date().toISOString(), revoked_reason: reason }).eq('id', id).is('revoked_at', null), 'revokeSession')
  },

  async revokeAllSessions(reason) {
    const res = await supabaseAdmin.from('admin_sessions')
      .update({ revoked_at: new Date().toISOString(), revoked_reason: reason }).is('revoked_at', null).select('id')
    return ((must(res, 'revokeAllSessions') as unknown[] | null) ?? []).length
  },

  async prune(beforeIso) {
    must(await supabaseAdmin.from('admin_login_attempts').delete().lt('created_at', beforeIso), 'prune attempts')
    must(await supabaseAdmin.from('admin_sessions').delete().lt('expires_at', beforeIso), 'prune sessions')
  },

  async insertAudit(entry) {
    const res = await supabaseAdmin.from('admin_audit_log').insert({
      session_id: entry.session_id, action: entry.action, target: entry.target,
      before: entry.before ?? null, after: entry.after ?? null, env: entry.env,
      outcome: entry.outcome, ref_id: entry.ref_id ?? null, ip_hash: entry.ip_hash ?? null,
    }).select('id').single()
    const row = must(res, 'insertAudit')
    if (!row) throw new Error('[admin-security] insertAudit: no row returned')
    return { id: (row as { id: string }).id }
  },
}

let override: AdminSecurityStore | null = null

/** The store the Admin code uses. Tests replace it; production never does. */
export function adminStore(): AdminSecurityStore {
  return override ?? supabaseAdminStore
}

/** Test seam. Pass null to restore the real store. */
export function __setAdminStoreForTests(store: AdminSecurityStore | null) {
  override = store
}
