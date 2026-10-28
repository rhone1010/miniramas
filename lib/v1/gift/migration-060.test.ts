// Migration 060 (legacy Gift batches generate only the selected effects; allowances counted in previews) against real Postgres (PGlite) on top of 046 to 059 with the same stand-ins for the live
// tables. Seeds what live data looks like BEFORE the migration (six-preview free batches, a pack consumed by a batch, an unused pack) and proves it is preserved; then: batches of 1 to 6, nothing
// auto-filled, unused free and pack previews kept across a repeat/refresh/new request, free-first then packs (split across packs), all-or-nothing refusal, replay, the account caps, the shared pack
// balance with the product-first flow, session deletion not refunding anything, closed permissions, and a safe re-run. Skipped where PGlite is not installed.

import { it, expect } from 'vitest'
import { createRequire } from 'node:module'
import fs from 'node:fs'

const candidates = [process.env.PGLITE_PATH, '../../../../.temp/collection-sql-test/node_modules/@electric-sql/pglite', 'E:/Dev/_recovery-staging/pg046/node_modules/@electric-sql/pglite'].filter(Boolean) as string[]
let PGlite: any = null
for (const c of candidates) { try { PGlite = createRequire(import.meta.url)(c).PGlite; break } catch { /* try the next */ } }
const U = (n: number) => `10000000-0000-4000-8000-00000000000${n}`
const eff = (n: number, from = 0, p = 'e') => Array.from({ length: n }, (_, i) => p + (from + i + 1))
const key = (n: number | string) => `batch-key-${String(n).padStart(4, '0')}`

it.skipIf(!PGlite)('migration 060: 1 to 6 selected effects, preview-unit allowances, shared pack balance, preserved data, permissions, re-run', async () => {
  const db = new PGlite()
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema storage;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
      create type public.print_order_status as enum ('created','paid','placed','in_production','shipped','delivered','cancelled','error');
      create table print_orders(id uuid primary key default gen_random_uuid(), status public.print_order_status not null default 'created', stripe_session_id text not null unique, stripe_payment_intent text, paid_at timestamptz, placed_at timestamptz, prodigi_order_id text, retail_total_cents int not null default 0, updated_at timestamptz default now());
      create table portfolios(id uuid primary key, purchase_id uuid, user_id uuid, series text, size int, status text, free_unlocks int, source_image text, composition jsonb, delivery text, pose text, framing text, subject text, aspect_ratio text, origin text not null default 'discovery');
      alter table portfolios add constraint portfolios_origin_purchase_check check ((origin = 'discovery' and purchase_id is not null) or origin = 'foyer' or origin = 'gift');
      create table portfolio_items(id uuid primary key default gen_random_uuid(), portfolio_id uuid, slot int, preset text, status text, preview_id uuid);
      create table preview_ledger(id uuid primary key, email text unique, ip_hash text, series text, preset text, resolution text, storage_path text, unlocked_at timestamptz);`)
    for (const m of ['046_print_upscale_jobs', '047_gift_wizard_sessions', '048_gift_orders', '049_gift_composition_geometry', '050_gift_previews_before_purchase', '051_gift_session_rate_limit', '052_gift_composition_repair', '055_gift_composition_jobs', '056_gift_final_approval', '057_gift_collection_entrance', '058_gift_preview_generation_record', '059_gift_generation_ledger']) await db.exec(fs.readFileSync(`supabase/migrations/${m}.sql`, 'utf8'))
    const q = async (sql: string, p: any[] = []) => (await db.query(sql, p)).rows
    const bad = async (sql: string, p: any[] = []) => { try { await db.query(sql, p); return null } catch (e: any) { return String(e.message) } }
    const mk = async (user: string, sha: string, flow = 'previews') => (await q(`insert into gift_sessions(user_id, source_sha256, source_width, source_height, series, master_aspect, expires_at, flow) values ($1,$2,1000,1000,'portraits','1:1', now() + interval '7 days', $3) returning id`, [user, sha, flow]))[0].id as string
    const ready = (s: string) => q(`update gift_previews set status='ready', master_path='m/'||id, preview_path='p/'||id where session_id=$1`, [s])
    const pack = async (user: string, n: string) => (await q('select gift_fulfill_preview_pack($1,$2,299) id', [user, 'cs_pack_' + n]))[0].id as string
    const packRow = async (id: string) => (await q('select status, units, consumed_batch_id, gift_pack_remaining(id) remaining from gift_preview_packs where id=$1', [id]))[0]
    const batchOf = async (id: string) => (await q('select kind, free_units, paid_units, pack_id, cardinality(effect_ids) n, (select count(*)::int from gift_previews where batch_id = b.id) previews from gift_batches b where id=$1', [id]))[0]
    const pf = fs.readFileSync('docs/GOVERNANCE/gift-060-preflight-and-verify.sql', 'utf8')

    // ── BEFORE 060: live-shaped data. U1: a session with two free batches of six and a third batch that consumed a pack; plus an unused pack.
    const L = await mk(U(1), 'photo-L')
    const old = (s: string, k: string, e: string[]) => q('select * from gift_reserve_batch($1,$2,$3,$4)', [s, U(1), k, e])
    const lb1 = (await old(L, 'legacy-key-1', eff(6)))[0]; await ready(L)
    const lb2 = (await old(L, 'legacy-key-2', eff(6, 6)))[0]; await ready(L)
    const P1 = await pack(U(1), 'old1')
    const lb3 = (await old(L, 'legacy-key-3', eff(6, 12)))[0]; await ready(L)
    expect([lb1.o_kind, lb2.o_kind, lb3.o_kind]).toEqual(['free', 'free', 'paid'])
    const P2 = await pack(U(1), 'old2')
    expect((await q('select status from gift_preview_packs where id=$1', [P1]))[0].status).toBe('consumed')
    const snap = async () => JSON.stringify([
      await q('select id, session_id, batch_index, kind, pack_id, idempotency_key, effect_ids from gift_batches order by id'), await q('select * from gift_previews order by id'),
      await q('select id, user_id, source_sha256, session_id, batch_id, generation_id from gift_free_grants order by id'),
      await q('select id, user_id, stripe_session_id, amount_cents, status, units, consumed_batch_id from gift_preview_packs order by id'),
      await q('select id, user_id, status, series from gift_sessions order by id')])
    const shortS = await mk(U(9), 'photo-short')
    const before = await snap()
    const pre = await q(pf)
    expect(pre.filter((r: any) => /^FAIL/.test(r.result)), JSON.stringify(pre)).toEqual([])
    expect(pre.find((r: any) => /gift_pack_draws table/.test(r.check_name)).result).toBe('not applied yet'); expect(pre.find((r: any) => /batch effects check/.test(r.check_name)).result).toMatch(/not applied yet/)
    expect(await bad('select * from gift_reserve_batch($1,$2,$3,$4)', [shortS, U(9), 'legacy-key-short', eff(3)])).toMatch(/six_distinct_effects_required/)      // the old rule: exactly six

    await db.exec(fs.readFileSync('supabase/migrations/060_gift_selected_effects.sql', 'utf8'))

    // ── EXISTING DATA IS PRESERVED
    { const after = await snap(); if (after !== before) { let i = 0; while (after[i] === before[i]) i++; throw new Error('pre-existing rows changed near: ' + before.slice(Math.max(0, i - 120), i + 160) + ' || ' + after.slice(Math.max(0, i - 120), i + 160)) } }          // every pre-existing row, byte for byte (the new columns are additions)
    expect(await q('select kind, free_units, paid_units from gift_batches where session_id=$1 order by batch_index', [L])).toEqual([{ kind: 'free', free_units: 6, paid_units: 0 }, { kind: 'free', free_units: 6, paid_units: 0 }, { kind: 'paid', free_units: 0, paid_units: 6 }])
    expect((await q('select units, generation_id from gift_free_grants where user_id=$1 order by created_at, id', [U(1)])).map((r: any) => r.units)).toEqual([6, 6])
    expect(await q('select pack_id, batch_id, units from gift_pack_draws')).toEqual([{ pack_id: P1, batch_id: lb3.o_batch_id, units: 6 }])      // the consumed pack was consumed whole
    expect(await packRow(P1)).toMatchObject({ status: 'consumed', remaining: 0 }); expect(await packRow(P2)).toMatchObject({ status: 'paid', remaining: 6, consumed_batch_id: null })
    expect((await q('select * from gift_allowance($1,$2)', [L, U(1)]))[0]).toEqual({ o_free_total: 12, o_free_used: 12, o_free_remaining: 0, o_reason: 'session_limit', o_paid_remaining: 6, o_paid_packs: 1 })
    const post = await q(pf); expect(post.filter((r: any) => /^FAIL/.test(r.result) || /not applied yet/.test(r.result)), JSON.stringify(post)).toEqual([])
    expect(post.find((r: any) => /browser roles/.test(r.check_name)).result).toBe('ok'); expect(post.find((r: any) => /functions: pack_remaining/.test(r.check_name)).result).toBe('7 of 7 present')
    expect((await q(`select count(*)::int n from pg_proc where proname in ('gift_reserve_batch','gift_free_status')`))[0].n).toBe(2)          // KEPT for the deployed build (not dropped, not overloaded) ...
    expect((await q(`select proname, count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace and proname in ('gift_reserve_batch','gift_free_status','gift_reserve_previews','gift_free_previews','gift_allowance','gift_free_counts','gift_pack_remaining') group by 1 order by 1`)).every((r: any) => r.n === 1)).toBe(true)          // ... and every name has exactly one definition

    // ── a legacy session keeps working from its pack, a preview at a time, and what it did not use is still there
    const l4 = (await q('select * from gift_reserve_previews($1,$2,$3,$4)', [L, U(1), key('L4'), eff(1, 18)]))[0]
    expect(l4).toMatchObject({ o_kind: 'paid', o_batch_index: 4, o_free_units: 0, o_paid_units: 1, o_reused: false }); await ready(L)
    expect(await packRow(P2)).toMatchObject({ status: 'paid', remaining: 5 })
    const l5 = (await q('select * from gift_reserve_previews($1,$2,$3,$4)', [L, U(1), key('L5'), eff(5, 19)]))[0]; await ready(L)
    expect(l5).toMatchObject({ o_paid_units: 5 }); expect(await packRow(P2)).toMatchObject({ status: 'consumed', remaining: 0, consumed_batch_id: l5.o_batch_id })
    expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4)', [L, U(1), key('L6'), eff(1, 24)])).toMatch(/payment_required/)

    // ── FRESH ACCOUNT: only the selected effects are generated, and only they are spent
    const A = await mk(U(2), 'photo-A')
    const res = (s: string, user: string, k: string, e: string[], caps: number[] = []) => q('select * from gift_reserve_previews($1,$2,$3,$4::text[]' + caps.map((_, i) => `,$${5 + i}`).join('') + ')', [s, user, k, e, ...caps])
    const free = async (s: string, user: string) => (await q('select * from gift_allowance($1,$2)', [s, user]))[0]
    expect(await free(A, U(2))).toEqual({ o_free_total: 12, o_free_used: 0, o_free_remaining: 12, o_reason: null, o_paid_remaining: 0, o_paid_packs: 0 })
    const a1 = (await res(A, U(2), key(1), eff(3)))[0]
    expect(a1).toMatchObject({ o_kind: 'free', o_batch_index: 1, o_free_units: 3, o_paid_units: 0, o_reused: false })
    expect(await batchOf(a1.o_batch_id)).toMatchObject({ n: 3, previews: 3, free_units: 3 })                  // exactly three previews exist: nothing was added
    expect(await q('select slot, effect_id from gift_previews where batch_id=$1 order by slot', [a1.o_batch_id])).toEqual([{ slot: 1, effect_id: 'e1' }, { slot: 2, effect_id: 'e2' }, { slot: 3, effect_id: 'e3' }])
    expect((await free(A, U(2))).o_free_remaining).toBe(9)                                                       // 12 - 3: the other nine are still there
    expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4)', [A, U(2), key(2), eff(1, 3)])).toMatch(/previous_batch_incomplete/)          // finish the batch you started first
    await ready(A)
    // a repeat of the same request (refresh, double click, retry after a dropped connection) returns the same batch and spends nothing more
    const again = (await res(A, U(2), key(1), eff(3)))[0]
    expect(again).toMatchObject({ o_batch_id: a1.o_batch_id, o_reused: true, o_free_units: 3, o_paid_units: 0 })
    expect((await q('select count(*)::int n from gift_free_grants where user_id=$1', [U(2)]))[0].n).toBe(1); expect((await free(A, U(2))).o_free_remaining).toBe(9)
    // later requests continue from what is left: 1, then 6, then 2
    const a2 = (await res(A, U(2), key(2), eff(1, 3)))[0]; await ready(A); expect(a2).toMatchObject({ o_batch_index: 2, o_free_units: 1 }); expect((await free(A, U(2))).o_free_remaining).toBe(8)
    const a3 = (await res(A, U(2), key(3), eff(6, 4)))[0]; await ready(A); expect(a3).toMatchObject({ o_batch_index: 3, o_free_units: 6 }); expect((await free(A, U(2))).o_free_remaining).toBe(2)
    expect((await q('select units from gift_free_grants where user_id=$1 order by created_at, id', [U(2)])).map((r: any) => r.units)).toEqual([3, 1, 6])
    // a request for more than is left, with nothing to pay with, is refused whole: nothing is generated and nothing is spent
    const spent = JSON.stringify([await q('select * from gift_batches where session_id=$1', [A]), await q('select * from gift_free_grants where user_id=$1', [U(2)]), await q('select * from gift_pack_draws')])
    expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4)', [A, U(2), key(4), eff(3, 10)])).toMatch(/payment_required/)
    expect(JSON.stringify([await q('select * from gift_batches where session_id=$1', [A]), await q('select * from gift_free_grants where user_id=$1', [U(2)]), await q('select * from gift_pack_draws')])).toBe(spent)
    const a4 = (await res(A, U(2), key(5), eff(2, 10)))[0]; await ready(A); expect(a4).toMatchObject({ o_free_units: 2, o_paid_units: 0, o_kind: 'free' })
    expect(await free(A, U(2))).toMatchObject({ o_free_remaining: 0, o_reason: 'session_limit' })

    // ── the selection itself is validated in the database as well: 1 to 6, distinct, not used before in the session
    const B = await mk(U(3), 'photo-B')
    for (const [what, e] of [['none', []], ['seven', eff(7)], ['a repeat', ['e1', 'e1']]] as Array<[string, string[]]>) expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4::text[])', [B, U(3), key('v' + what.length), e]), what).toMatch(/invalid_effect_selection/)
    expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4::text[])', [B, U(3), key('vnull'), null])).toMatch(/invalid_effect_selection/)
    expect((await res(B, U(3), key('b1'), ['x1', 'x2']))[0].o_free_units).toBe(2); await ready(B)
    expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4)', [B, U(3), key('b2'), ['x2', 'x3']])).toMatch(/effect_already_used/)
    expect((await free(B, U(3))).o_free_remaining).toBe(10)                                                      // the refused attempts spent nothing
    expect(await bad(`update gift_batches set effect_ids = '{}' where id = $1`, [a1.o_batch_id])).toMatch(/check/i)                              // the table itself refuses 0 and 7
    expect(await bad(`update gift_batches set effect_ids = $2 where id = $1`, [a1.o_batch_id, eff(7)])).toMatch(/check/i)
    expect(await bad(`update gift_batches set paid_units = 1 where id = $1`, [a1.o_batch_id])).toMatch(/check/i)                                  // free + paid must equal the effects

    // ── FREE FIRST, THEN PACKS: one request may use both, and a pack is only drawn on for what free cannot cover
    const C = await mk(U(4), 'photo-C')
    await res(C, U(4), key('c1'), eff(6)); await ready(C); await res(C, U(4), key('c2'), eff(5, 6)); await ready(C)          // 11 of 12 free used
    const K1 = await pack(U(4), 'k1')
    const c3 = (await res(C, U(4), key('c3'), eff(4, 11)))[0]; await ready(C)
    expect(c3).toMatchObject({ o_kind: 'paid', o_free_units: 1, o_paid_units: 3 })
    expect(await batchOf(c3.o_batch_id)).toMatchObject({ kind: 'paid', free_units: 1, paid_units: 3, pack_id: K1, n: 4, previews: 4 })
    expect(await packRow(K1)).toMatchObject({ status: 'paid', remaining: 3 })                                    // the pack's other three previews are kept
    expect((await free(C, U(4)))).toMatchObject({ o_free_remaining: 0, o_paid_remaining: 3, o_paid_packs: 1 })
    expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4)', [C, U(4), key('c4'), eff(4, 15)])).toMatch(/payment_required/)          // 3 left, 4 asked: nothing is trimmed
    expect(await packRow(K1)).toMatchObject({ status: 'paid', remaining: 3 }); expect((await q('select count(*)::int n from gift_batches where session_id=$1', [C]))[0].n).toBe(3)
    // a request that spans two packs draws the older first and records both
    const K2 = await pack(U(4), 'k2')
    const c4 = (await res(C, U(4), key('c5'), eff(5, 15)))[0]; await ready(C)
    expect(c4).toMatchObject({ o_kind: 'paid', o_free_units: 0, o_paid_units: 5 })
    expect(await q('select pack_id, units from gift_pack_draws where batch_id=$1 order by units desc', [c4.o_batch_id])).toEqual([{ pack_id: K1, units: 3 }, { pack_id: K2, units: 2 }])
    expect(await packRow(K1)).toMatchObject({ status: 'consumed', remaining: 0, consumed_batch_id: c4.o_batch_id }); expect(await packRow(K2)).toMatchObject({ status: 'paid', remaining: 4 })
    expect((await batchOf(c4.o_batch_id)).pack_id).toBe(K1)                                                      // the batch points at the first pack; the draws say the whole story
    expect(await q('select * from gift_allowance($1,$2)', [C, U(4)])).toEqual([{ o_free_total: 12, o_free_used: 12, o_free_remaining: 0, o_reason: 'session_limit', o_paid_remaining: 4, o_paid_packs: 1 }])

    // ── ONE PACK BALANCE for the batches and the product-first flow
    const G = await mk(U(4), 'photo-G', 'generations')
    await q('select gift_choose_effect($1,$2,$3)', [G, U(4), 'bronze'])
    expect((await q('select * from gift_generation_status($1,$2)', [G, U(4)]))[0].o_paid_units).toBe(4)          // the generation flow sees what the batches left
    const gen = (k: string) => q('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,0,6,18,60,10)', [G, U(4), k, 'fine_art:12x18', 'a667', '2:3'])      // session cap 0: this one is paid
    const g1 = (await gen(key('g1')))[0]; expect(g1.o_kind).toBe('paid'); expect(await packRow(K2)).toMatchObject({ remaining: 3 })
    const g2 = (await gen(key('g2')))[0], g3 = (await gen(key('g3')))[0]; expect(await packRow(K2)).toMatchObject({ status: 'paid', remaining: 1 })
    // the batches take the last of it; the pack is consumed by a batch (consumed_batch_id set) ...
    const D = await mk(U(4), 'photo-D')
    await res(D, U(4), key('d1'), eff(1, 40), [0, 12, 36, 120])                                                  // free cap 0 for this session: paid
    expect(await packRow(K2)).toMatchObject({ status: 'consumed', remaining: 0 })
    expect(await bad('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,0,6,18,60,10)', [G, U(4), key('g4'), 'fine_art:12x18', 'a667', '2:3'])).toMatch(/payment_required/)
    // ... and a generation that then fails gives its unit back, and the pack is usable again (059 would have left it consumed)
    await q('select gift_fail_generation($1,$2,$3)', [g1.o_generation_id, U(4), 'nb2_failed'])
    expect(await packRow(K2)).toMatchObject({ status: 'paid', remaining: 1 }); expect((await q('select consumed_at from gift_preview_packs where id=$1', [K2]))[0].consumed_at).toBeNull()
    expect((await q('select * from gift_generation_status($1,$2)', [G, U(4)]))[0].o_paid_units).toBe(1)
    expect((await gen(key('g1')))[0]).toMatchObject({ o_generation_id: g1.o_generation_id, o_kind: 'paid' })          // the retry of the failed one takes it again
    expect(await packRow(K2)).toMatchObject({ status: 'consumed', remaining: 0 })
    void g2; void g3

    // ── THE ACCOUNT CAPS, in previews: per photograph across sessions, per 24 hours, in total; and the ledger outlives the session
    const P_ = await mk(U(5), 'photo-P'); await res(P_, U(5), key('p1'), eff(6)); await ready(P_); await res(P_, U(5), key('p2'), eff(4, 6)); await ready(P_)
    const P2s = await mk(U(5), 'photo-P')                                                                       // a new session of the same photograph
    expect(await free(P2s, U(5))).toMatchObject({ o_free_used: 0, o_free_remaining: 2, o_reason: null })         // 12 per photograph, 10 used
    expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4)', [P2s, U(5), key('p3'), eff(3, 20)])).toMatch(/payment_required/)
    expect((await res(P2s, U(5), key('p4'), eff(2, 20)))[0]).toMatchObject({ o_free_units: 2 }); await ready(P2s)
    expect(await free(P2s, U(5))).toMatchObject({ o_free_used: 2, o_free_remaining: 0, o_reason: 'photo_limit' })          // this session used 2, but the photograph's 12 are spent
    await q('delete from gift_sessions where id = any($1::uuid[])', [[P_, P2s]])                                  // delete both: the ledger does not forget
    const P3s = await mk(U(5), 'photo-P'); expect(await free(P3s, U(5))).toMatchObject({ o_free_remaining: 0, o_reason: 'photo_limit' })
    const day = async (caps: number[]) => (await q('select * from gift_free_previews($1,$2,$3,$4,$5,$6)', [await mk(U(5), 'photo-Q' + caps.join('-')), U(5), ...caps]))[0]
    expect(await day([12, 12, 12, 120])).toMatchObject({ o_available: false, o_reason: 'daily_limit', o_remaining: 0 })
    expect(await day([12, 12, 36, 12])).toMatchObject({ o_available: false, o_reason: 'lifetime_limit' })
    expect(await day([12, 12, 14, 120])).toMatchObject({ o_available: true, o_remaining: 2, o_reason: null })       // the tightest cap decides how many are left

    // ── a deleted session never gives back a purchased preview
    const E = await mk(U(6), 'photo-E'); await res(E, U(6), key('e1'), eff(6)); await ready(E); await res(E, U(6), key('e2'), eff(6, 6)); await ready(E)
    const KE = await pack(U(6), 'ke'); await res(E, U(6), key('e3'), eff(2, 12)); await ready(E)
    expect(await packRow(KE)).toMatchObject({ remaining: 4 })
    await q('delete from gift_sessions where id=$1', [E])
    expect(await packRow(KE)).toMatchObject({ status: 'paid', remaining: 4 }); expect(await q('select units, batch_id from gift_pack_draws where pack_id=$1', [KE])).toEqual([{ units: 2, batch_id: null }])
    const E2 = await mk(U(6), 'photo-E2'); expect((await res(E2, U(6), key('e4'), eff(3), [0, 12, 36, 120]))[0]).toMatchObject({ o_paid_units: 3 }); expect(await packRow(KE)).toMatchObject({ remaining: 1 })

    // ── one account cannot read or spend another's allowance
    expect(await bad('select * from gift_allowance($1,$2)', [A, U(3)])).toMatch(/session_not_found/)
    expect(await bad('select * from gift_reserve_previews($1,$2,$3,$4)', [A, U(3), key('x1'), eff(1, 60)])).toMatch(/session_not_found/)

    // ── permissions: service role only
    expect(await q(`select p.proname, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') b, has_function_privilege('service_role', p.oid, 'execute') c
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('gift_pack_remaining','gift_allowance','gift_free_counts','gift_free_previews','gift_reserve_previews','gift_free_status','gift_reserve_batch','gift_generation_slot','gift_reserve_generation','gift_fail_generation','gift_generation_status') order by 1`))
      .toEqual(['gift_allowance', 'gift_fail_generation', 'gift_free_counts', 'gift_free_previews', 'gift_free_status', 'gift_generation_slot', 'gift_generation_status', 'gift_pack_remaining', 'gift_reserve_batch', 'gift_reserve_generation', 'gift_reserve_previews'].map(proname => ({ proname, a: false, b: false, c: true })))
    expect(await q(`select has_table_privilege('anon','public.gift_pack_draws','select') a, has_table_privilege('authenticated','public.gift_pack_draws','select') b, has_table_privilege('service_role','public.gift_pack_draws','insert') c`)).toEqual([{ a: false, b: false, c: true }])

    // ── re-running 060 changes nothing (and a second run does not re-backfill)
    const final = JSON.stringify([await q('select * from gift_batches order by id'), await q('select * from gift_free_grants order by id'), await q('select * from gift_pack_draws order by id'), await q('select * from gift_preview_packs order by id')])
    await db.exec(fs.readFileSync('supabase/migrations/060_gift_selected_effects.sql', 'utf8'))
    expect(JSON.stringify([await q('select * from gift_batches order by id'), await q('select * from gift_free_grants order by id'), await q('select * from gift_pack_draws order by id'), await q('select * from gift_preview_packs order by id')])).toBe(final)
    expect((await res(await mk(U(7), 'photo-R'), U(7), key('r1'), eff(2)))[0]).toMatchObject({ o_free_units: 2 })
  } finally { await db.close() }
}, 120_000)
