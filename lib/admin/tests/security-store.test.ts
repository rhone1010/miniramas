import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

// A recording stand-in for the Supabase query builder. No network, no database.
const calls = vi.hoisted(() => ({ log: [] as any[], result: { data: null as any, error: null as any, count: 0 as number } }))
vi.mock('@/lib/supabase', () => {
  const chain = (table: string, op: string, args: any[]) => {
    const rec: any = { table, op, args, filters: [] as any[] }
    calls.log.push(rec)
    const q: any = new Proxy(() => {}, {
      get: (_t, prop: string) => {
        if (prop === 'then') return (res: any) => res({ ...calls.result })
        return (...a: any[]) => { rec.filters.push([prop, ...a]); return q }
      },
    })
    return q
  }
  return { supabaseAdmin: { from: (t: string) => ({
    insert: (...a: any[]) => chain(t, 'insert', a), select: (...a: any[]) => chain(t, 'select', a),
    update: (...a: any[]) => chain(t, 'update', a), delete: (...a: any[]) => chain(t, 'delete', a),
  }) } }
})
import { supabaseAdminStore as store } from '../security-store'

beforeEach(() => { calls.log = []; calls.result = { data: null, error: null, count: 0 } })

describe('supabase-backed store', () => {
  it('counts attempts for one bucket since a time, via a head count', async () => {
    calls.result.count = 3
    expect(await store.countAttempts('ip:abc', '2026-01-01T00:00:00Z')).toBe(3)
    const c = calls.log[0]
    expect(c.table).toBe('admin_login_attempts')
    expect(c.filters).toEqual(expect.arrayContaining([['eq', 'bucket', 'ip:abc'], ['gte', 'created_at', '2026-01-01T00:00:00Z']]))
  })
  it('revokes only a session that is not already revoked (first revocation wins)', async () => {
    await store.revokeSession('sid', 'logout')
    expect(calls.log[0].filters).toEqual(expect.arrayContaining([['eq', 'id', 'sid'], ['is', 'revoked_at', null]]))
  })
  it('sign-out-everywhere touches only unrevoked sessions and reports the count', async () => {
    calls.result.data = [{ id: 'a' }, { id: 'b' }]
    expect(await store.revokeAllSessions('sign_out_everywhere')).toBe(2)
    expect(calls.log[0].filters).toEqual(expect.arrayContaining([['is', 'revoked_at', null]]))
  })
  it('stores the token HASH column only: the insert has no raw-token field', async () => {
    calls.result.data = { id: 'sid' }
    await store.createSession({ tokenHash: 'h', expiresAt: '2026-01-08T00:00:00Z', ipHash: null, userAgent: null })
    expect(Object.keys(calls.log[0].args[0]).sort()).toEqual(['expires_at', 'ip_hash', 'token_hash', 'user_agent'])
  })
  it('throws on a database error so callers can fail closed', async () => {
    calls.result.error = { message: 'boom' }
    await expect(store.findSession('h')).rejects.toThrow(/boom/)
    await expect(store.countAttempts('b', 'x')).rejects.toThrow(/boom/)
    await expect(store.insertAudit({ session_id: null, action: 'a', target: null, before: null, after: null, env: 'local', outcome: 'requested' })).rejects.toThrow(/boom/)
  })
})

describe('schema readiness probe', () => {
  it('ready when all three tables answer', async () => {
    expect(await store.schemaReady()).toBe(true)
    expect(calls.log.map(c => c.table)).toEqual(['admin_login_attempts', 'admin_sessions', 'admin_audit_log'])
  })
  it('not ready ONLY for a clear "does not exist" answer', async () => {
    for (const error of [{ code: 'PGRST205', message: 'x' }, { code: '42P01', message: 'x' }, { message: 'relation "admin_sessions" does not exist' }, { message: "Could not find the table 'public.admin_sessions' in the schema cache" }]) {
      calls.result.error = error
      expect(await store.schemaReady(), JSON.stringify(error)).toBe(false)
    }
  })
  it('any other fault throws, so callers fail closed instead of assuming "not installed"', async () => {
    for (const error of [{ code: '42501', message: 'permission denied for table admin_sessions' }, { message: 'fetch failed' }, { code: '57014', message: 'statement timeout' }]) {
      calls.result.error = error
      await expect(store.schemaReady()).rejects.toThrow()
    }
  })
  it('the known-client lookup is scoped to one client hash and a start time', async () => {
    calls.result.count = 1
    expect(await store.hasRecentSessionFromClient('h1', '2026-10-01T00:00:00Z')).toBe(true)
    expect(calls.log[0].filters).toEqual(expect.arrayContaining([['eq', 'ip_hash', 'h1'], ['gte', 'created_at', '2026-10-01T00:00:00Z']]))
    calls.result.count = 0
    expect(await store.hasRecentSessionFromClient('h2', 'x')).toBe(false)
  })
})

describe('migration 063', () => {
  const file = path.resolve(__dirname, '../../../supabase/migrations/063_admin_security.sql')
  const sql = fs.readFileSync(file, 'utf8')
  const tables = ['admin_login_attempts', 'admin_sessions', 'admin_audit_log']

  it('enables RLS on every table and defines no policy', () => {
    for (const t of tables) expect(sql).toMatch(new RegExp(`alter table public\\.${t}\\s+enable row level security`))
    expect(sql).not.toMatch(/create policy/i)
  })
  it('revokes every browser role and grants service_role explicitly', () => {
    for (const t of tables) {
      expect(sql).toMatch(new RegExp(`revoke all on table public\\.${t}\\s+from public, anon, authenticated`))
      expect(sql).toMatch(new RegExp(`grant [a-z, ]+ on table public\\.${t}\\s+to service_role`))
    }
    expect(sql).not.toMatch(/\bto\s+(anon|authenticated|public)\b/i)
  })
  it('keeps the audit log append-only for the API (insert and select only)', () => {
    const g = sql.match(/grant ([a-z, ]+) on table public\.admin_audit_log\s+to service_role/)![1].split(',').map(s => s.trim())
    expect(g.sort()).toEqual(['insert', 'select'])
  })
  it('stores no raw token, password or raw IP column', () => {
    const ddl = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n')
    expect(ddl).not.toMatch(/\b(raw_token|session_token|password)\b/i)
    expect(ddl).not.toMatch(/\bip\s+(text|inet)\b/i)
    expect(ddl).toMatch(/token_hash\s+text not null unique/)
  })
  it('indexes the known-client lookup the login throttle depends on', () => {
    expect(sql).toMatch(/create index if not exists admin_sessions_client_idx on public\.admin_sessions \(ip_hash, created_at desc\)/)
  })
  it('is forward-only: no drop or truncate, no change to an existing object', () => {
    const ddl = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n')
    expect(ddl).not.toMatch(/\bdrop\s+(table|column|function|policy)\b/i)
    expect(ddl).not.toMatch(/\btruncate\b/i)
    expect(ddl).not.toMatch(/alter table (?!public\.admin_)/i)
  })
})
