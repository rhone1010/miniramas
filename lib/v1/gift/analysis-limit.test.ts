import { createRequire } from 'node:module'
import { describe, it, expect } from 'vitest'
import { analysisAttemptKey } from './analysis-limit'
import { supabaseGiftStore } from './store'
import { SESSION_ATTEMPTS } from './policy'

let PGlite: any = null
for (const candidate of [process.env.PGLITE_PATH, '../../../../.temp/collection-sql-test/node_modules/@electric-sql/pglite', 'E:/Dev/_recovery-staging/pg046/node_modules/@electric-sql/pglite'].filter(Boolean) as string[]) {
  try { PGlite = createRequire(import.meta.url)(candidate).PGlite; break } catch {}
}

function rig(email = 'customer@example.com', confirmed = true) {
  const rows: Record<string, any[]> = { purchases: [], print_orders: [], gift_preview_packs: [] }
  const calls: any[] = []
  const db: any = {
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: { id, email, email_confirmed_at: confirmed ? '2026-10-01' : null } } }) } },
    rpc: async (name: string, args: any) => { calls.push([name, args]); return {} },
    from(table: string) {
      let owner = '', id = ''
      const query: any = { select: () => query, eq: (key: string, value: string) => { owner = key; id = value; return query }, not: () => query, order: () => query, limit: () => query,
        maybeSingle: async () => ({ data: rows[table].filter(r => r[owner] === id && r.paid_at).sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at))[0] ?? null }) }
      return query
    },
  }
  return { rows, calls, db }
}

describe('analysis policy uses authenticated identity and confirmed purchases', () => {
  it('exempts only the confirmed owner account, without consuming the attempt ledger', async () => {
    const owner = rig('Rich1hone@gmail.com')
    await supabaseGiftStore(owner.db).recordSessionAttempt('owner', 'photo')
    expect(owner.calls).toHaveLength(0)
    for (const r of [rig(), rig('rich1hone@gmail.com', false)]) {
      await supabaseGiftStore(r.db).recordSessionAttempt('customer', 'photo')
      expect(r.calls[0]).toEqual(['gift_record_session_attempt', { p_user: 'customer', p_sha: 'photo', p_photo_cap: 20, p_hour_cap: SESSION_ATTEMPTS.perAccountHour, p_day_cap: SESSION_ATTEMPTS.perAccountDay }])
    }
  })
  for (const [table, owner] of [['purchases', 'user_id'], ['print_orders', 'owner_key'], ['gift_preview_packs', 'user_id']]) {
    it(`a completed ${table} purchase resets each image once, while unpaid and other users' purchases do not`, async () => {
      const { db, rows } = rig()
      rows[table].push({ id: 'unpaid', [owner]: 'user', paid_at: null }, { id: 'other-user', [owner]: 'other', paid_at: '2026-10-30T12:00:00Z' })
      expect(await analysisAttemptKey(db, 'user', 'photo')).toBe('photo')
      rows[table].push({ id: 'purchase-1', [owner]: 'user', paid_at: '2026-10-30T13:00:00Z' })
      const first = await analysisAttemptKey(db, 'user', 'photo')
      expect(first).not.toBe('photo')
      expect(await analysisAttemptKey(db, 'user', 'photo')).toBe(first)
      expect(await analysisAttemptKey(db, 'user', 'another-photo')).not.toBe(first)
      rows[table].push({ id: 'purchase-2', [owner]: 'user', paid_at: '2026-10-30T14:00:00Z' })
      expect(await analysisAttemptKey(db, 'user', 'photo')).not.toBe(first)
    })
  }
  it('uses the latest purchase across categories and fails closed on unavailable identity or purchase records', async () => {
    const { db, rows } = rig()
    rows.purchases.push({ id: 'digital', user_id: 'user', paid_at: '2026-10-29T12:00:00Z' })
    const before = await analysisAttemptKey(db, 'user', 'photo')
    rows.gift_preview_packs.push({ id: 'pack', user_id: 'user', paid_at: '2026-10-30T12:00:00Z' })
    expect(await analysisAttemptKey(db, 'user', 'photo')).not.toBe(before)
    db.from = () => { throw Error('database unavailable') }
    await expect(analysisAttemptKey(db, 'user', 'photo')).rejects.toThrow('database unavailable')
    db.auth.admin.getUserById = async () => ({ error: Error('auth unavailable') })
    await expect(analysisAttemptKey(db, 'user', 'photo')).rejects.toThrow('analysis_identity_unavailable')
  })
})

it.skipIf(!PGlite)('the existing PostgreSQL ledger enforces 20 and permits 20 more after each paid purchase', async () => {
  const fs = await import('node:fs')
  const pg = new PGlite(), { db, rows } = rig(), user = '10000000-0000-4000-8000-000000000001'
  try {
    await pg.exec('create role anon; create role authenticated; create role service_role;')
    await pg.exec(fs.readFileSync('supabase/migrations/051_gift_session_rate_limit.sql', 'utf8'))
    db.rpc = async (_: string, args: any) => {
      try { await pg.query('select gift_record_session_attempt($1,$2,$3,$4,$5)', [args.p_user,args.p_sha,args.p_hour_cap,args.p_day_cap,args.p_photo_cap]); return {} }
      catch (error) { return { error } }
    }
    const store = supabaseGiftStore(db)
    for (let i=0;i<20;i++) await store.recordSessionAttempt(user,'photo')
    await expect(store.recordSessionAttempt(user,'photo')).rejects.toMatchObject({code:'rate_limited'})
    let day=20
    for (const [table, owner] of [['purchases','user_id'],['print_orders','owner_key'],['gift_preview_packs','user_id']]) {
      rows[table].push({id:table+'-paid',[owner]:user,paid_at:`2026-10-${day++}T12:00:00Z`})
      for(let i=0;i<20;i++)await store.recordSessionAttempt(user,'photo')
      await expect(store.recordSessionAttempt(user,'photo')).rejects.toMatchObject({code:'rate_limited'})
    }
    await store.recordSessionAttempt(user,'different-photo')
  } finally { await pg.close() }
}, 30000)
