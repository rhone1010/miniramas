// Migration 060 must be safe for BOTH the build that is deployed now (batch-shaped caller: gift_reserve_batch / gift_free_status with p_*_cap in batches, always six effects) and the new build
// (gift_reserve_previews / gift_free_previews / gift_allowance, caps in previews). Real Postgres (PGlite) on top of 046 to 059, with the same stand-ins for the live tables as migration-060.test.ts.
//   1. DIFFERENTIAL: the same old-caller session, run on a database at 059 and on one at 060, gives the same answers, line for line (the old functions are the old API, not a new one).
//   2. MIXED: old and new callers on one account share ONE allowance and ONE pack balance, in both directions.
//   3. NO GAP: 060 applied one section at a time, with an old caller acting between EVERY pair of sections, never loses a function and never breaks a constraint; what an old caller wrote in
//      between is caught up by the last section.
//   4. RESOLUTION: every function name has exactly one definition; old names accept only old argument names, new names only new ones.
//   5. RE-APPLICATION and ROLLBACK: re-running 060 (also after 059) changes no row; the old build keeps working against data the new build wrote.
// Skipped where PGlite is not installed.

import { it, expect } from 'vitest'
import { createRequire } from 'node:module'
import fs from 'node:fs'

const candidates = [process.env.PGLITE_PATH, '../../../../.temp/collection-sql-test/node_modules/@electric-sql/pglite', 'E:/Dev/_recovery-staging/pg046/node_modules/@electric-sql/pglite'].filter(Boolean) as string[]
let PGlite: any = null
for (const c of candidates) { try { PGlite = createRequire(import.meta.url)(c).PGlite; break } catch { /* try the next */ } }
const U = (n: number) => `10000000-0000-4000-8000-00000000000${n}`
const eff = (n: number, from = 0, p = 'e') => Array.from({ length: n }, (_, i) => p + (from + i + 1))
const key = (n: number | string) => `batch-key-${String(n).padStart(4, '0')}`

const STANDINS = `create role anon; create role authenticated; create role service_role; create schema storage;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create type public.print_order_status as enum ('created','paid','placed','in_production','shipped','delivered','cancelled','error');
  create table print_orders(id uuid primary key default gen_random_uuid(), status public.print_order_status not null default 'created', stripe_session_id text not null unique, stripe_payment_intent text, paid_at timestamptz, placed_at timestamptz, prodigi_order_id text, retail_total_cents int not null default 0, updated_at timestamptz default now());
  create table portfolios(id uuid primary key, purchase_id uuid, user_id uuid, series text, size int, status text, free_unlocks int, source_image text, composition jsonb, delivery text, pose text, framing text, subject text, aspect_ratio text, origin text not null default 'discovery');
  alter table portfolios add constraint portfolios_origin_purchase_check check ((origin = 'discovery' and purchase_id is not null) or origin = 'foyer' or origin = 'gift');
  create table portfolio_items(id uuid primary key default gen_random_uuid(), portfolio_id uuid, slot int, preset text, status text, preview_id uuid);
  create table preview_ledger(id uuid primary key, email text unique, ip_hash text, series text, preset text, resolution text, storage_path text, unlocked_at timestamptz);`
const M059 = ['046_print_upscale_jobs', '047_gift_wizard_sessions', '048_gift_orders', '049_gift_composition_geometry', '050_gift_previews_before_purchase', '051_gift_session_rate_limit', '052_gift_composition_repair', '055_gift_composition_jobs', '056_gift_final_approval', '057_gift_collection_entrance', '058_gift_preview_generation_record', '059_gift_generation_ledger']
const sql060 = () => fs.readFileSync('supabase/migrations/060_gift_selected_effects.sql', 'utf8')
/** The migration in its numbered sections: [header, 1, 2, ... 7]. */
const sections060 = () => sql060().split(/^(?=-- [1-7]\. )/m)

async function boot(apply060: boolean | number = false) {
  const db = new PGlite()
  await db.exec(STANDINS)
  for (const m of M059) await db.exec(fs.readFileSync(`supabase/migrations/${m}.sql`, 'utf8'))
  if (apply060 === true) await db.exec(sql060())
  else if (typeof apply060 === 'number') for (const s of sections060().slice(0, apply060 + 1)) await db.exec(s)          // header + sections 1..n
  const q = async (s: string, p: any[] = []) => (await db.query(s, p)).rows
  const bad = async (s: string, p: any[] = []) => { try { await db.query(s, p); return null } catch (e: any) { return String(e.message) } }
  const mk = async (user: string, sha: string) => (await q(`insert into gift_sessions(user_id, source_sha256, source_width, source_height, series, master_aspect, expires_at, flow) values ($1,$2,1000,1000,'portraits','1:1', now() + interval '7 days', 'previews') returning id`, [user, sha]))[0].id as string
  const ready = (s: string) => q(`update gift_previews set status='ready', master_path='m/'||id, preview_path='p/'||id where session_id=$1`, [s])
  const pack = async (user: string, n: string) => (await q('select gift_fulfill_preview_pack($1,$2,299) id', [user, 'cs_pack_' + n]))[0].id as string
  const packRow = async (id: string) => (await q('select status, units, gift_pack_remaining(id) remaining from gift_preview_packs where id=$1', [id]))[0]
  return { db, q, bad, mk, ready, pack, packRow }
}
type Rig = Awaited<ReturnType<typeof boot>>

/** What the DEPLOYED build does: the batch-shaped calls, caps in batches, six effects. Every answer is recorded as plain values. */
const oldCall = {
  status: async (r: Rig, s: string, user: string, caps?: number[]) => { const x = await r.q(caps ? 'select * from gift_free_status($1,$2,$3,$4,$5,$6)' : 'select * from gift_free_status($1,$2)', caps ? [s, user, ...caps] : [s, user]); return x[0] },
  reserve: async (r: Rig, s: string, user: string, k: string, e: string[], caps?: number[]) => {
    try { const x = await r.q(caps ? 'select * from gift_reserve_batch($1,$2,$3,$4,$5,$6,$7,$8)' : 'select * from gift_reserve_batch($1,$2,$3,$4)', caps ? [s, user, k, e, ...caps] : [s, user, k, e]); const { o_batch_id, ...rest } = x[0]; return { ...rest, hasId: !!o_batch_id } } catch (err: any) { return 'ERR ' + String(err.message) }
  },
}
const failed = (x: any) => typeof x === 'string'

async function oldBuildSession(r: Rig, tag: string) {
  const T: any[] = []
  const A = U(1), B = U(2), C = U(3)
  const sA = await r.mk(A, 'photo-A-' + tag)
  T.push(await oldCall.status(r, sA, A))
  T.push(await oldCall.reserve(r, sA, A, key('k1'), eff(6))); await r.ready(sA)
  T.push(await oldCall.status(r, sA, A))
  T.push(await oldCall.reserve(r, sA, A, key('k2'), eff(6, 6))); await r.ready(sA)
  T.push(await oldCall.status(r, sA, A))
  T.push(await oldCall.status(r, sA, A, [3, 3, 6, 20]))                                                         // the same photograph, with a roomier session cap: a third free batch would be allowed
  T.push(await oldCall.reserve(r, sA, A, key('k3'), eff(6, 12)))                                                // nothing left, no pack: payment_required
  const P = await r.pack(A, 'p-' + tag)
  T.push(await oldCall.reserve(r, sA, A, key('k3'), eff(6, 12))); await r.ready(sA)                              // paid from the pack
  T.push(await r.q('select status, units from gift_preview_packs where id=$1', [P]).then(x => x[0]))                                    // (plain columns: gift_pack_remaining only exists from 060)
  T.push(await oldCall.reserve(r, sA, A, key('k1'), eff(6)))                                                    // a replay returns the same batch
  T.push(await oldCall.reserve(r, sA, A, key('k3'), eff(6, 12)))
  T.push(await oldCall.reserve(r, sA, A, key('k4'), eff(3, 30)))                                                // the old rule: exactly six
  T.push(await oldCall.reserve(r, sA, A, key('k5'), ['x1', 'x1', 'x2', 'x3', 'x4', 'x5']))
  T.push(await oldCall.reserve(r, sA, A, key('k6'), eff(6)))                                                    // effects already used
  const sB = await r.mk(B, 'photo-B-' + tag)
  T.push(await oldCall.reserve(r, sB, B, key('b1'), eff(6, 40)))
  T.push(await oldCall.reserve(r, sB, B, key('b2'), eff(6, 50)))                                                // the previous batch is not ready
  await r.ready(sB)
  T.push(await oldCall.reserve(r, sB, B, key('b2'), eff(6, 50)))
  const sA2 = await r.mk(A, 'photo-A-' + tag)                                                                   // a new session of the same photograph: the photograph's two batches are spent
  T.push(await oldCall.status(r, sA2, A))
  const sC = await r.mk(C, 'photo-C-' + tag)
  T.push(await oldCall.reserve(r, sC, C, key('c1'), eff(6, 60))); await r.ready(sC)
  T.push(await oldCall.status(r, sC, C, [2, 2, 1, 20]))                                                         // 24 hours: one batch allowed, one used
  T.push(await oldCall.status(r, sC, C, [2, 2, 6, 1]))                                                          // lifetime
  T.push(await oldCall.status(r, sC, C, [1, 2, 6, 20]))                                                         // session
  T.push(await r.bad('select * from gift_free_status($1,$2)', [sC, U(9)]).then(String))                         // someone else's session
  T.push(await oldCall.reserve(r, sC, U(9), key('c2'), eff(6, 70)))
  T.push(await r.q('select kind, cardinality(effect_ids) n from gift_batches order by created_at, batch_index, id').then(x => x.map((b: any) => `${b.kind}:${b.n}`)))
  T.push(await r.q('select status, units from gift_preview_packs order by id').then(x => x.map((p: any) => `${p.status}:${p.units}`)))
  return T
}

it.skipIf(!PGlite)('060 compat 1: the deployed build gets identical answers from a 059 database and a 060 database', async () => {
  const base = await boot(false), mig = await boot(true)
  try {
    const t059 = await oldBuildSession(base, 'x'), t060 = await oldBuildSession(mig, 'x')
    expect(t060).toEqual(t059)
    // and the transcript is the one we think it is (so the comparison is not of two empty answers)
    expect(t059[0]).toEqual({ o_available: true, o_used_in_session: 0, o_reason: null })
    expect(t059[2]).toEqual({ o_available: true, o_used_in_session: 1, o_reason: null }); expect(t059[4]).toEqual({ o_available: false, o_used_in_session: 2, o_reason: 'session_limit' })
    expect(t059[5]).toEqual({ o_available: true, o_used_in_session: 2, o_reason: null })
    expect(t059[6]).toMatch(/payment_required/); expect(t059[7]).toMatchObject({ o_kind: 'paid', o_batch_index: 3, o_reused: false })
    expect(t059[9]).toMatchObject({ o_reused: true }); expect(t059[11]).toMatch(/six_distinct_effects_required/); expect(t059[13]).toMatch(/effect_already_used/); expect(t059[15]).toMatch(/previous_batch_incomplete/)
    expect(t059[17]).toEqual({ o_available: false, o_used_in_session: 0, o_reason: 'photo_limit' })
    expect(t059[19]).toEqual({ o_available: false, o_used_in_session: 1, o_reason: 'daily_limit' }); expect(t059[20]).toEqual({ o_available: false, o_used_in_session: 1, o_reason: 'lifetime_limit' })
    expect(t059[21]).toEqual({ o_available: false, o_used_in_session: 1, o_reason: 'session_limit' })
    expect(failed(t059[23])).toBe(true)
    // on 060 the accounting under the old API is in previews, and it adds up: 6 + 6 free, 6 from the pack, none of it a partial batch
    expect(await mig.q(`select sum(free_units)::int f, sum(paid_units)::int p from gift_batches where user_id=$1`, [U(1)])).toEqual([{ f: 12, p: 6 }])
    expect(await mig.q(`select sum(units)::int n from gift_pack_draws`)).toEqual([{ n: 6 }])
  } finally { await base.db.close(); await mig.db.close() }
}, 120_000)

it.skipIf(!PGlite)('060 compat 2: old and new callers share one allowance and one pack balance, in both directions', async () => {
  const r = await boot(true)
  try {
    const newRes = (s: string, user: string, k: string, e: string[], caps: number[] = [12, 12, 36, 120]) => r.q('select * from gift_reserve_previews($1,$2,$3,$4::text[],$5,$6,$7,$8)', [s, user, k, e, ...caps])
    const allowance = async (s: string, user: string) => (await r.q('select * from gift_allowance($1,$2)', [s, user]))[0]
    // free: new 3, then old 6, then new 3 more: 12 in all, nothing double counted
    const s1 = await r.mk(U(1), 'mix-1')
    const n1 = (await newRes(s1, U(1), key('n1'), eff(3)))[0]; await r.ready(s1)
    expect(n1).toMatchObject({ o_free_units: 3, o_paid_units: 0 })
    expect(await oldCall.status(r, s1, U(1))).toEqual({ o_available: true, o_used_in_session: 1, o_reason: null })              // 3 used = one batch (rounded up); 9 left >= 6
    const o1 = await oldCall.reserve(r, s1, U(1), key('o1'), eff(6, 3)); await r.ready(s1)
    expect(o1).toMatchObject({ o_kind: 'free', o_batch_index: 2 })
    expect(await allowance(s1, U(1))).toMatchObject({ o_free_used: 9, o_free_remaining: 3 })
    expect(await oldCall.status(r, s1, U(1))).toEqual({ o_available: false, o_used_in_session: 2, o_reason: 'session_limit' })    // only 3 left: not a whole old batch
    expect(await oldCall.reserve(r, s1, U(1), key('o2'), eff(6, 9))).toMatch(/payment_required/)                                   // the old caller cannot be given half a set; nothing is spent
    expect(await allowance(s1, U(1))).toMatchObject({ o_free_used: 9, o_free_remaining: 3 })
    expect((await newRes(s1, U(1), key('n2'), eff(3, 9)))[0]).toMatchObject({ o_free_units: 3 }); await r.ready(s1)             // the new caller takes exactly what is left
    expect(await allowance(s1, U(1))).toMatchObject({ o_free_used: 12, o_free_remaining: 0, o_reason: 'session_limit' })

    // packs: one pack of 6. new takes 4, the old build is refused (2 left), new takes 2, a second pack serves the old build whole
    const s2 = await r.mk(U(2), 'mix-2'); await r.q(`select gift_fulfill_preview_pack($1,'cs_mix_a',299)`, [U(2)])
    const caps0 = [0, 0, 0, 0]
    expect((await newRes(s2, U(2), key('m1'), eff(4), caps0))[0]).toMatchObject({ o_kind: 'paid', o_paid_units: 4 }); await r.ready(s2)
    expect(await oldCall.reserve(r, s2, U(2), key('m2'), eff(6, 4), [0, 0, 0, 0])).toMatch(/payment_required/)
    expect((await newRes(s2, U(2), key('m3'), eff(2, 4), caps0))[0]).toMatchObject({ o_paid_units: 2 }); await r.ready(s2)
    const pk = (await r.q('select id, status from gift_preview_packs where user_id=$1', [U(2)]))[0]; expect(pk.status).toBe('consumed')
    await r.q(`select gift_fulfill_preview_pack($1,'cs_mix_b',299)`, [U(2)])
    const m4 = await oldCall.reserve(r, s2, U(2), key('m4'), eff(6, 6), [0, 0, 0, 0]); await r.ready(s2)
    expect(m4).toMatchObject({ o_kind: 'paid' }); expect(failed(m4)).toBe(false)
    expect(await r.q(`select coalesce(sum(units),0)::int n from gift_pack_draws where pack_id in (select id from gift_preview_packs where user_id=$1)`, [U(2)])).toEqual([{ n: 12 }])
    expect(await r.q(`select count(*)::int n from gift_preview_packs where user_id=$1 and status='consumed'`, [U(2)])).toEqual([{ n: 2 }])

    // free + pack split by the old caller: 11 free used by the new one, 1 free left + a pack of 6: the old caller's six = 1 free + 5 pack
    const s3 = await r.mk(U(3), 'mix-3'); await newRes(s3, U(3), key('p1'), eff(6)); await r.ready(s3); await newRes(s3, U(3), key('p2'), eff(5, 6)); await r.ready(s3)
    const p3 = await r.pack(U(3), 'mix-3')
    const sp = await oldCall.reserve(r, s3, U(3), key('p3'), eff(6, 11)); await r.ready(s3)
    expect(sp).toMatchObject({ o_kind: 'paid' }); expect(await r.packRow(p3)).toMatchObject({ status: 'paid', remaining: 1 })
    expect(await r.q(`select free_units, paid_units from gift_batches where session_id=$1 order by batch_index`, [s3])).toEqual([{ free_units: 6, paid_units: 0 }, { free_units: 5, paid_units: 0 }, { free_units: 1, paid_units: 5 }])

    // the product-first flow draws on the same pack
    const g = await r.mk(U(3), 'mix-g'); await r.q(`update gift_sessions set flow='generations' where id=$1`, [g]); await r.q('select gift_choose_effect($1,$2,$3)', [g, U(3), 'bronze'])
    expect((await r.q('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,0,6,18,60,5)', [g, U(3), key('g1'), 'fine_art:12x18', 'a667', '2:3']))[0].o_kind).toBe('paid')
    expect(await r.packRow(p3)).toMatchObject({ status: 'consumed', remaining: 0 })
    expect(await oldCall.reserve(r, s3, U(3), key('p4'), eff(6, 20))).toMatch(/payment_required/)
  } finally { await r.db.close() }
}, 120_000)

it.skipIf(!PGlite)('060 compat 3: applied one section at a time, with an old caller between every pair of sections, nothing breaks and nothing is lost', async () => {
  const n = sections060().length - 1
  expect(n).toBe(7)
  for (let cut = 0; cut <= n; cut++) {
    const r = await boot(cut)                                                                  // sections 1..cut applied; cut 0 = none (a 059 database)
    try {
      // legacy data written before 060: a free batch, a pack consumed whole, an open pack
      const L = await r.mk(U(1), 'seed-L')
      expect(await oldCall.reserve(r, L, U(1), key('s1'), eff(6))).toMatchObject({ o_kind: 'free' }); await r.ready(L)
      const P1 = await r.pack(U(1), 'seed1'); const P2 = await r.pack(U(1), 'seed2')
      // ...the build already deployed keeps working at THIS cut: free batch, then a pack (the pack is consumed by the old function body if sections 5+ are not applied yet)
      expect(await oldCall.reserve(r, L, U(1), key('s2'), eff(6, 6))).toMatchObject({ o_kind: 'free' }); await r.ready(L)
      expect(await oldCall.status(r, L, U(1))).toEqual({ o_available: false, o_used_in_session: 2, o_reason: 'session_limit' })
      const pk = await oldCall.reserve(r, L, U(1), key('s3'), eff(6, 12)); await r.ready(L)
      expect(pk, 'cut ' + cut).toMatchObject({ o_kind: 'paid', o_batch_index: 3 })
      // finish the migration from where it stopped
      for (const s of sections060().slice(cut + 1)) await r.db.exec(s)
      // everything an old caller wrote at that cut is now accounted for exactly: the constraints held, the pack stays spent, the grants say six
      expect(await r.q(`select kind, free_units, paid_units, cardinality(effect_ids) n from gift_batches where session_id=$1 order by batch_index`, [L]), 'cut ' + cut)
        .toEqual([{ kind: 'free', free_units: 6, paid_units: 0, n: 6 }, { kind: 'free', free_units: 6, paid_units: 0, n: 6 }, { kind: 'paid', free_units: 0, paid_units: 6, n: 6 }])
      expect((await r.q(`select units from gift_free_grants where user_id=$1 order by created_at, id`, [U(1)])).map((x: any) => x.units), 'cut ' + cut).toEqual([6, 6])
      const consumed = (await r.q(`select id from gift_preview_packs where user_id=$1 and status='consumed'`, [U(1)])).map((x: any) => x.id)
      expect(consumed.length, 'cut ' + cut).toBe(1)
      expect(await r.q(`select gift_pack_remaining(id) rem from gift_preview_packs where id = $1`, [consumed[0]])).toEqual([{ rem: 0 }])        // spent, with a draw that says so
      const open = (await r.q(`select id from gift_preview_packs where user_id=$1 and status='paid'`, [U(1)]))[0].id
      expect(await r.q(`select gift_pack_remaining($1) rem`, [open])).toEqual([{ rem: 6 }])
      expect(await r.q(`select coalesce(sum(units),0)::int n from gift_pack_draws`)).toEqual([{ n: 6 }])
      void P1; void P2
      // and both builds keep working afterwards
      // ... the old build asks again: the session's 12 free are spent, so the other (still unused) pack serves it whole; the new build then sees nothing left to buy with
      expect(await oldCall.reserve(r, L, U(1), key('s4'), eff(6, 18)), 'cut ' + cut).toMatchObject({ o_kind: 'paid', o_batch_index: 4 }); await r.ready(L)
      expect(await r.q(`select count(*)::int n from gift_preview_packs where user_id=$1 and status='consumed'`, [U(1)]), 'cut ' + cut).toEqual([{ n: 2 }])
      expect(await oldCall.reserve(r, L, U(1), key('s5'), eff(6, 24)), 'cut ' + cut).toMatch(/payment_required/)
      const after = await r.q('select * from gift_allowance($1,$2)', [L, U(1)]); expect(after[0], 'cut ' + cut).toMatchObject({ o_free_remaining: 0, o_paid_remaining: 0, o_paid_packs: 0 })
      expect(await r.q(`select coalesce(sum(units),0)::int n from gift_pack_draws`), 'cut ' + cut).toEqual([{ n: 12 }])
    } finally { await r.db.close() }
  }
}, 300_000)

it.skipIf(!PGlite)('060 compat 4: every function name has one definition; old names take old argument names, new names take new ones', async () => {
  const r = await boot(true)
  try {
    const names = ['gift_pack_remaining', 'gift_allowance', 'gift_free_counts', 'gift_free_previews', 'gift_reserve_previews', 'gift_free_status', 'gift_reserve_batch', 'gift_generation_slot', 'gift_reserve_generation', 'gift_fail_generation', 'gift_generation_status']
    const defs = await r.q(`select proname, count(*)::int n from pg_proc where pronamespace='public'::regnamespace and proname = any($1::text[]) group by 1 order by 1`, [names])
    expect(defs.map((d: any) => d.proname)).toEqual([...names].sort()); expect(defs.every((d: any) => d.n === 1)).toBe(true)
    // the old functions keep 050's exact signature, defaults and result
    expect(await r.q(`select pg_get_function_identity_arguments(oid) a, pg_get_function_result(oid) r from pg_proc where proname='gift_reserve_batch'`)).toEqual([{ a: 'p_session uuid, p_user uuid, p_key text, p_effects text[], p_session_cap integer, p_photo_cap integer, p_24h_cap integer, p_total_cap integer', r: 'TABLE(o_batch_id uuid, o_batch_index integer, o_kind text, o_reused boolean)' }])
    expect(await r.q(`select pg_get_function_identity_arguments(oid) a, pg_get_function_result(oid) r from pg_proc where proname='gift_free_status'`)).toEqual([{ a: 'p_session uuid, p_user uuid, p_session_cap integer, p_photo_cap integer, p_24h_cap integer, p_total_cap integer', r: 'TABLE(o_available boolean, o_used_in_session integer, o_reason text)' }])
    // named calls (what PostgREST sends) resolve only to the function whose argument names they use
    const s = await r.mk(U(1), 'res-1')
    expect(await r.bad(`select * from gift_reserve_batch(p_session := $1, p_user := $2, p_key := $3, p_effects := $4::text[], p_session_previews := 12, p_photo_previews := 12, p_24h_previews := 36, p_total_previews := 120)`, [s, U(1), key('r1'), eff(6)])).toMatch(/does not exist/)
    expect(await r.bad(`select * from gift_reserve_previews(p_session := $1, p_user := $2, p_key := $3, p_effects := $4::text[], p_session_cap := 2, p_photo_cap := 2, p_24h_cap := 6, p_total_cap := 20)`, [s, U(1), key('r1'), eff(6)])).toMatch(/does not exist/)
    expect(await r.bad(`select * from gift_free_status(p_session := $1, p_user := $2, p_session_previews := 12)`, [s, U(1)])).toMatch(/does not exist/)
    expect(await r.bad(`select * from gift_free_previews(p_session := $1, p_user := $2, p_session_cap := 2)`, [s, U(1)])).toMatch(/does not exist/)
    expect(await r.bad(`select * from gift_reserve_batch(p_session := $1, p_user := $2, p_key := $3, p_effects := $4::text[], p_session_cap := 2, p_photo_cap := 2, p_24h_cap := 6, p_total_cap := 20)`, [s, U(1), key('r2'), eff(6)])).toBeNull()
    expect(await r.bad(`select * from gift_reserve_previews(p_session := $1, p_user := $2, p_key := $3, p_effects := $4::text[], p_session_previews := 12, p_photo_previews := 12, p_24h_previews := 36, p_total_previews := 120)`, [s, U(1), key('r3'), eff(0)])).toMatch(/invalid_effect_selection/)
    // the old build's units are batches: a cap of 2 means 12 previews, so the new function with the same intent is 12
    await r.ready(s)
    expect((await r.q(`select * from gift_free_status(p_session := $1, p_user := $2, p_session_cap := 2, p_photo_cap := 2, p_24h_cap := 6, p_total_cap := 20)`, [s, U(1)]))[0]).toEqual({ o_available: true, o_used_in_session: 1, o_reason: null })
    expect((await r.q(`select * from gift_free_previews(p_session := $1, p_user := $2, p_session_previews := 12, p_photo_previews := 12, p_24h_previews := 36, p_total_previews := 120)`, [s, U(1)]))[0]).toMatchObject({ o_used_in_session: 6, o_remaining: 6, o_total: 12 })
    // no browser role may call any of them
    expect(await r.q(`select count(*)::int n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname = any($1::text[]) and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`, [names])).toEqual([{ n: 0 }])
  } finally { await r.db.close() }
}, 120_000)

it.skipIf(!PGlite)('060 compat 5: re-applying 060 (also after 059) changes no row; the old build keeps working on data the new build wrote', async () => {
  const r = await boot(true)
  try {
    const newRes = (s: string, user: string, k: string, e: string[], caps: number[] = [12, 12, 36, 120]) => r.q('select * from gift_reserve_previews($1,$2,$3,$4::text[],$5,$6,$7,$8)', [s, user, k, e, ...caps])
    const snap = async () => JSON.stringify([await r.q('select * from gift_batches order by id'), await r.q('select * from gift_free_grants order by id'), await r.q('select * from gift_pack_draws order by id'), await r.q('select * from gift_preview_packs order by id'), await r.q('select * from gift_generations order by id')])
    const s = await r.mk(U(1), 'rb-1'); await newRes(s, U(1), key('a'), eff(2)); await r.ready(s); await newRes(s, U(1), key('b'), eff(1, 2)); await r.ready(s)
    const P = await r.pack(U(1), 'rb'); const s2 = await r.mk(U(1), 'rb-2'); await newRes(s2, U(1), key('c'), eff(4, 10), [0, 0, 0, 0]); await r.ready(s2)
    expect(await r.packRow(P)).toMatchObject({ status: 'paid', remaining: 2 })
    const before = await snap()
    await r.db.exec(sql060()); expect(await snap()).toBe(before)                                // the second run changes no row
    await r.db.exec(sql060()); expect(await snap()).toBe(before)                                // nor the third
    // 059 must NOT be re-run once partial batches exist: it re-adds its six-effect check, which refuses them. The refusal is whole (nothing changes) and 060 sets it right.
    const refused = await r.db.exec(fs.readFileSync('supabase/migrations/059_gift_generation_ledger.sql', 'utf8')).then(() => null, (e: any) => String(e.message))
    expect(refused).toMatch(/gift_batches_effects_check_059/); expect(await snap()).toBe(before)
    expect((await r.q(`select prosrc from pg_proc where proname='gift_generation_slot'`))[0].prosrc).toContain('gift_pack_remaining')
    // ROLLBACK OF THE APPLICATION: the previous build (batch-shaped) goes on against data the new build wrote (batches of 2, 1 and 4; a pack with 2 left)
    // 3 of the session's 12 previews were used by the new build (batches of 2 and 1): the old build reads that as one batch used, and a whole free batch (6 of the 9 left) still available
    expect(await oldCall.status(r, s, U(1))).toEqual({ o_available: true, o_used_in_session: 1, o_reason: null })
    expect(await oldCall.reserve(r, s, U(1), key('d'), eff(6, 20))).toMatchObject({ o_kind: 'free', o_batch_index: 3 }); await r.ready(s)
    expect((await r.q('select * from gift_allowance($1,$2)', [s, U(1)]))[0]).toMatchObject({ o_free_used: 9, o_free_remaining: 3, o_paid_remaining: 2, o_paid_packs: 1 })
    // the pack's 2 remaining previews are not a whole set of six: the old build is refused, and nothing is spent
    const s3 = await r.mk(U(1), 'rb-3'); const drawsBefore = (await r.q('select coalesce(sum(units),0)::int n from gift_pack_draws'))[0].n
    expect(await oldCall.reserve(r, s3, U(1), key('e'), eff(6, 30), [0, 0, 0, 0])).toMatch(/payment_required/)
    expect((await r.q('select coalesce(sum(units),0)::int n from gift_pack_draws'))[0].n).toBe(drawsBefore); expect(await r.packRow(P)).toMatchObject({ status: 'paid', remaining: 2 })
    // the new build can still use those 2
    expect((await newRes(s3, U(1), key('f'), eff(2, 30), [0, 0, 0, 0]))[0]).toMatchObject({ o_paid_units: 2 }); expect(await r.packRow(P)).toMatchObject({ status: 'consumed', remaining: 0 })
  } finally { await r.db.close() }
}, 120_000)

it.skipIf(!PGlite)('060 compat 6: on legacy-only data, re-running 059 and then 060 restores the same functions and changes no row', async () => {
  const r = await boot(true)
  try {
    const snap = async () => JSON.stringify([await r.q('select * from gift_batches order by id'), await r.q('select * from gift_free_grants order by id'), await r.q('select * from gift_pack_draws order by id'), await r.q('select * from gift_preview_packs order by id')])
    const s = await r.mk(U(1), 'again-1'); expect(await oldCall.reserve(r, s, U(1), key('a'), eff(6))).toMatchObject({ o_kind: 'free' }); await r.ready(s)
    const bodies = async () => JSON.stringify(await r.q(`select proname, prosrc from pg_proc where pronamespace='public'::regnamespace and proname like 'gift\_%' order by proname, oid`))
    const before = await snap(), fnBefore = await bodies()
    await r.db.exec(fs.readFileSync('supabase/migrations/059_gift_generation_ledger.sql', 'utf8'))         // the generation bodies go back to 059's ...
    expect(await bodies()).not.toBe(fnBefore)
    await r.db.exec(sql060())                                                                              // ... and 060 puts them right again
    expect(await bodies()).toBe(fnBefore); expect(await snap()).toBe(before)
    expect(await oldCall.reserve(r, s, U(1), key('b'), eff(6, 6))).toMatchObject({ o_kind: 'free', o_batch_index: 2 })
  } finally { await r.db.close() }
}, 120_000)

it.skipIf(!PGlite)('060 compat 7: a row written the OLD way after the cut-over (a call that was in flight) is completed, not refused or miscounted', async () => {
  const r = await boot(true)
  try {
    const user = U(1)
    const s = await r.mk(user, 'straggler')
    // what 050's function body did, statement for statement: a free batch with no units, a grant of the default size, a consumed pack with no draw
    const P = await r.pack(user, 'straggler')
    const b = (await r.q(`insert into gift_batches(session_id, user_id, batch_index, kind, idempotency_key, effect_ids) values ($1,$2,1,'free',$3,$4) returning id`, [s, user, key('old1'), eff(6)]))[0].id
    for (let i = 1; i <= 6; i++) await r.q(`insert into gift_previews(batch_id, session_id, slot, effect_id) values ($1,$2,$3,$4)`, [b, s, i, 'e' + i])
    await r.q(`insert into gift_free_grants(user_id, source_sha256, session_id, batch_id) values ($1,'straggler',$2,$3)`, [user, s, b])
    expect(await r.q(`select free_units, paid_units from gift_batches where id=$1`, [b])).toEqual([{ free_units: 6, paid_units: 0 }])
    expect(await r.q(`select units from gift_free_grants where batch_id=$1`, [b])).toEqual([{ units: 6 }])
    await r.ready(s)
    const s2 = await r.mk(user, 'straggler-2')
    const b2 = (await r.q(`insert into gift_batches(session_id, user_id, batch_index, kind, pack_id, idempotency_key, effect_ids) values ($1,$2,1,'paid',$3,$4,$5) returning id`, [s2, user, P, key('old2'), eff(6, 10)]))[0].id
    await r.q(`update gift_preview_packs set status='consumed', consumed_at=now(), consumed_batch_id=$2 where id=$1`, [P, b2])
    expect(await r.q(`select free_units, paid_units from gift_batches where id=$1`, [b2])).toEqual([{ free_units: 0, paid_units: 6 }])
    expect(await r.q(`select pack_id, batch_id, units from gift_pack_draws`)).toEqual([{ pack_id: P, batch_id: b2, units: 6 }])
    expect(await r.packRow(P)).toMatchObject({ status: 'consumed', remaining: 0 })
    // the new build writing its own rows is not touched by the triggers: 3 free previews stay 3, and a pack draw is recorded once
    const s3 = await r.mk(U(2), 'straggler-3')
    const n = (await r.q('select * from gift_reserve_previews($1,$2,$3,$4::text[])', [s3, U(2), key('new1'), eff(3)]))[0]
    expect(n).toMatchObject({ o_free_units: 3 }); expect(await r.q(`select units from gift_free_grants where batch_id=$1`, [n.o_batch_id])).toEqual([{ units: 3 }])
    const P2 = await r.pack(U(2), 'straggler-new'); await r.ready(s3)
    const s4 = await r.mk(U(2), 'straggler-4'); await r.q('select * from gift_reserve_previews($1,$2,$3,$4::text[],0,0,0,0)', [s4, U(2), key('new2'), eff(6, 10)])
    expect(await r.q(`select coalesce(sum(units),0)::int n from gift_pack_draws where pack_id=$1`, [P2])).toEqual([{ n: 6 }]); expect(await r.q(`select count(*)::int n from gift_pack_draws where pack_id=$1`, [P2])).toEqual([{ n: 1 }])
  } finally { await r.db.close() }
}, 120_000)

