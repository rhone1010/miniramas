// lib/admin/security-store.memory.ts
//
// In-memory AdminSecurityStore for tests. Mirrors the semantics the real tables
// give: unique token hash, first revocation wins, append-only audit.
// Never imported by application code.

import type { AdminSecurityStore, AuditEntry, SessionRow } from './security-store'

export type MemoryStore = AdminSecurityStore & {
  attempts: Array<{ bucket: string; created_at: string }>
  sessions: Array<SessionRow & { ip_hash?: string | null }>
  audit: Array<AuditEntry & { id: string; created_at: string }>
  /** Make the named methods throw, to test fail-closed behavior. */
  failing: Set<keyof AdminSecurityStore>
  /** Simulates "migration 063 not installed". */
  schemaMissing: boolean
}

export function memoryAdminStore(now: () => Date = () => new Date()): MemoryStore {
  let seq = 0
  const id = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`
  const s: MemoryStore = {
    attempts: [], sessions: [], audit: [], failing: new Set(), schemaMissing: false,
    async recordAttempt(bucket) { guard('recordAttempt'); s.attempts.push({ bucket, created_at: now().toISOString() }) },
    async countAttempts(bucket, sinceIso) {
      guard('countAttempts')
      return s.attempts.filter(a => a.bucket === bucket && a.created_at >= sinceIso).length
    },
    async clearAttempts(bucket) { guard('clearAttempts'); s.attempts = s.attempts.filter(a => a.bucket !== bucket) },
    async createSession({ tokenHash, expiresAt, ipHash }) {
      guard('createSession')
      if (s.sessions.some(x => x.token_hash === tokenHash)) throw new Error('duplicate token_hash')
      const row: SessionRow & { ip_hash?: string | null } = {
        ip_hash: ipHash, id: id(), token_hash: tokenHash, created_at: now().toISOString(), last_seen_at: now().toISOString(),
        expires_at: expiresAt, revoked_at: null, revoked_reason: null,
      }
      s.sessions.push(row)
      return { id: row.id }
    },
    async findSession(tokenHash) { guard('findSession'); return s.sessions.find(x => x.token_hash === tokenHash) ?? null },
    async touchSession(sid, atIso) {
      guard('touchSession')
      const r = s.sessions.find(x => x.id === sid && !x.revoked_at)
      if (r) r.last_seen_at = atIso
    },
    async revokeSession(sid, reason) {
      guard('revokeSession')
      const r = s.sessions.find(x => x.id === sid)
      if (r && !r.revoked_at) { r.revoked_at = now().toISOString(); r.revoked_reason = reason }
    },
    async revokeAllSessions(reason) {
      guard('revokeAllSessions')
      let n = 0
      for (const r of s.sessions) if (!r.revoked_at) { r.revoked_at = now().toISOString(); r.revoked_reason = reason; n++ }
      return n
    },
    async prune(beforeIso) {
      guard('prune')
      s.attempts = s.attempts.filter(a => a.created_at >= beforeIso)
      s.sessions = s.sessions.filter(x => x.expires_at >= beforeIso)
    },
    async insertAudit(entry) {
      guard('insertAudit')
      const row = { ...entry, id: id(), created_at: now().toISOString() }
      s.audit.push(row)
      return { id: row.id }
    },
    async schemaReady() { guard('schemaReady'); return !s.schemaMissing },
    async hasRecentSessionFromClient(ipHash, sinceIso) {
      guard('hasRecentSessionFromClient')
      return s.sessions.some(x => x.ip_hash === ipHash && x.created_at >= sinceIso)
    },
  }
  function guard(m: keyof AdminSecurityStore) { if (s.failing.has(m)) throw new Error(`injected failure: ${m}`) }
  return s
}
