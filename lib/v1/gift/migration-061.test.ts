// Migration 061 (at most three versions of one picture shape per session) against real Postgres (PGlite) on top of 046 to 060 with the same stand-ins for the live tables. Proves: nothing existing is
// touched or backfilled; the fourth non-failed generation of one shape is refused; a failed one and a post-purchase correction do not count; a repeat of an earlier request is answered before the check;
// another shape has its own three; a session that already held more than three keeps every row; the function keeps its signature and its closed permissions; a re-run is safe. Skipped where PGlite is not installed.

import { it, expect } from 'vitest'
import { createRequire } from 'node:module'
import fs from 'node:fs'

const candidates = [process.env.PGLITE_PATH, '../../../../.temp/collection-sql-test/node_modules/@electric-sql/pglite', 'E:/Dev/_recovery-staging/pg046/node_modules/@electric-sql/pglite'].filter(Boolean) as string[]
let PGlite: any = null
for (const c of candidates) { try { PGlite = createRequire(import.meta.url)(c).PGlite; break } catch { /* try the next */ } }
const U1 = '10000000-0000-4000-8000-000000000001'
const key = (n: number | string) => `ver-key-${String(n).padStart(4, '0')}`
const MIGRATIONS = ['046_print_upscale_jobs', '047_gift_wizard_sessions', '048_gift_orders', '049_gift_composition_geometry', '050_gift_previews_before_purchase', '051_gift_session_rate_limit', '052_gift_composition_repair', '055_gift_composition_jobs', '056_gift_final_approval', '057_gift_collection_entrance', '058_gift_preview_generation_record', '059_gift_generation_ledger', '060_gift_selected_effects']

it.skipIf(!PGlite)('migration 061: three versions per picture shape, enforced under the session lock; nothing existing touched; same signature and permissions; re-run', async () => {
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
    for (const m of MIGRATIONS) await db.exec(fs.readFileSync(`supabase/migrations/${m}.sql`, 'utf8'))
    const q = async (sql: string, p: any[] = []) => (await db.query(sql, p)).rows
    const bad = async (sql: string, p: any[] = []) => { try { await db.query(sql, p); return null } catch (e: any) { return String(e.message) } }
    const mk = async (sha: string) => (await q(`insert into gift_sessions(user_id, source_sha256, source_width, source_height, series, master_aspect, expires_at, flow) values ($1,$2,1000,1000,'portraits','1:1', now() + interval '7 days', 'generations') returning id`, [U1, sha]))[0].id as string
    const reserve = (s: string, k: string, geometry = 'a667', caps: number[] = [100, 100, 100, 100]) => q('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [s, U1, k, 'fine_art:12x18', geometry, '2:3', ...caps, 10])
    const snap = async () => JSON.stringify([await q('select * from gift_generations order by id'), await q('select * from gift_free_grants order by id'), await q('select id, status, units from gift_preview_packs order by id')])
    const finish = async (gid: string) => { await q('select * from gift_claim_generation($1,$2)', [gid, U1]); await q('select gift_complete_generation($1,$2,$3,$4,$5,$6,$7,$8)', [gid, U1, `m/${gid}`, `p/${gid}`, 100, 150, 'sha-' + gid, '{}']) }

    // ── before 061: a session already holds five generations of one shape (059/060 allowed it), one failed
    const old = await mk('photo-old'); await q('select gift_choose_effect($1,$2,$3)', [old, U1, 'bronze'])
    const oldIds: string[] = []; for (let i = 1; i <= 5; i++) oldIds.push((await reserve(old, key(i)))[0].o_generation_id)
    expect(await q('select count(*)::int n from gift_generations where session_id=$1', [old])).toEqual([{ n: 5 }])
    const before = await snap()
    const pf = fs.readFileSync('docs/GOVERNANCE/gift-061-preflight-and-verify.sql', 'utf8')
    const pre = await q(pf); expect(pre.filter((r: any) => /^FAIL/.test(r.result)), JSON.stringify(pre)).toEqual([])
    expect(pre.find((r: any) => /^version rule \(3/.test(r.check_name)).result).toBe('not applied yet'); expect(pre.find((r: any) => /MORE than three/.test(r.check_name)).result).toBe('1')          // the seeded session with five
    await db.exec(fs.readFileSync('supabase/migrations/061_gift_generation_versions.sql', 'utf8'))
    const post = await q(pf); expect(post.filter((r: any) => /^FAIL/.test(r.result)), JSON.stringify(post)).toEqual([])
    expect(post.find((r: any) => /^version rule \(3/.test(r.check_name)).result).toBe('installed'); expect(post.find((r: any) => /browser roles/.test(r.check_name)).result).toBe('ok')
    expect(post.find((r: any) => /replay of a failed key/.test(r.check_name)).result).toBe('installed')
    expect(await snap()).toBe(before)                                                                                                   // nothing was updated, backfilled or deleted
    expect(await bad('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,100,100,100,100,10)', [old, U1, key(6), 'fine_art:12x18', 'a667', '2:3'])).toMatch(/version_limit/)          // it cannot make another...
    expect((await reserve(old, key(2)))[0]).toMatchObject({ o_reused: true, o_generation_id: oldIds[1] })                              // ...but a repeat of an earlier request still answers
    expect(await q('select count(*)::int n from gift_generations where session_id=$1', [old])).toEqual([{ n: 5 }])                      // and all five are still there

    // ── the rule on a new session
    const s = await mk('photo-new'); await q('select gift_choose_effect($1,$2,$3)', [s, U1, 'bronze'])
    const a = (await reserve(s, key('a')))[0].o_generation_id, b = (await reserve(s, key('b')))[0].o_generation_id, c = (await reserve(s, key('c')))[0].o_generation_id
    expect(await bad('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,100,100,100,100,10)', [s, U1, key('d'), 'fine_art:12x18', 'a667', '2:3'])).toMatch(/version_limit/)          // the fourth, even though none is delivered yet (they will be versions)
    expect(await q('select count(*)::int n from gift_generations where session_id=$1', [s])).toEqual([{ n: 3 }])
    expect((await reserve(s, key('d'), 'a1000'))[0].o_reused).toBe(false)                                                               // another shape has its own three
    // a failed generation is not a version: its slot is free again
    await q('select * from gift_claim_generation($1,$2)', [b, U1]); await q('select gift_fail_generation($1,$2,$3)', [b, U1, 'nb2_failed'])
    expect((await reserve(s, key('e')))[0].o_reused).toBe(false)
    expect(await bad('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,100,100,100,100,10)', [s, U1, key('f'), 'fine_art:12x18', 'a667', '2:3'])).toMatch(/version_limit/)
    // replaying the FAILED key is a new attempt and needs a version slot: three others exist, so it is refused and stays failed (no sequence can exceed three)
    const grantsBefore = (await q('select count(*)::int n from gift_free_grants'))[0].n
    expect(await bad('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,100,100,100,100,10)', [s, U1, key('b'), 'fine_art:12x18', 'a667', '2:3'])).toMatch(/version_limit/)
    expect((await q('select status from gift_generations where id=$1', [b]))[0].status).toBe('failed'); expect((await q('select count(*)::int n from gift_free_grants'))[0].n).toBe(grantsBefore)          // nothing was taken for it
    await finish(a); await finish(c)
    expect((await q('select count(*)::int n from gift_generations where session_id=$1 and geometry_key=$2 and status <> $3', [s, 'a667', 'failed']))[0].n).toBe(3)
    // with a slot free again, the replay is allowed (a delivered version's shape is unchanged: it is a failed one being retried)
    const t2 = await mk('photo-two'); await q('select gift_choose_effect($1,$2,$3)', [t2, U1, 'bronze'])
    const f1 = (await reserve(t2, key('p')))[0].o_generation_id; await q('select * from gift_claim_generation($1,$2)', [f1, U1]); await q('select gift_fail_generation($1,$2,$3)', [f1, U1, 'nb2_failed'])
    expect(await bad('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,100,100,100,100,10)', [t2, U1, key('p'), 'fine_art:12x18', 'a667', '2:3'])).toBeNull()
    expect((await q('select status from gift_generations where id=$1', [f1]))[0].status).toBe('pending')

    // ── permissions and signature: unchanged
    await db.exec('set role anon')
    expect(await bad('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6)', [s, U1, key('z'), 'fine_art:12x18', 'a667', '2:3'])).toMatch(/permission denied/)
    await db.exec('reset role')
    expect((await q(`select count(*)::int n from pg_proc where proname = 'gift_reserve_generation'`))[0].n).toBe(1)                     // one definition: the same signature was replaced, none added
    await db.exec(fs.readFileSync('supabase/migrations/061_gift_generation_versions.sql', 'utf8'))                                     // a re-run changes nothing
    expect((await q(`select count(*)::int n from pg_proc where proname = 'gift_reserve_generation'`))[0].n).toBe(1)
  } finally { await db.close() }
}, 120000)

it.skipIf(!PGlite)('migration 061 fails closed without 060 or 059 and changes nothing there; the whole chain 046 to 061 applies in order and again', async () => {
  const setup = `create role anon; create role authenticated; create role service_role; create schema storage;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    create type public.print_order_status as enum ('created','paid','placed','in_production','shipped','delivered','cancelled','error');
    create table print_orders(id uuid primary key default gen_random_uuid(), status public.print_order_status not null default 'created', stripe_session_id text not null unique, stripe_payment_intent text, paid_at timestamptz, placed_at timestamptz, prodigi_order_id text, retail_total_cents int not null default 0, updated_at timestamptz default now());
    create table portfolios(id uuid primary key, purchase_id uuid, user_id uuid, series text, size int, status text, free_unlocks int, source_image text, composition jsonb, delivery text, pose text, framing text, subject text, aspect_ratio text, origin text not null default 'discovery');
    alter table portfolios add constraint portfolios_origin_purchase_check check ((origin = 'discovery' and purchase_id is not null) or origin = 'foyer' or origin = 'gift');
    create table portfolio_items(id uuid primary key default gen_random_uuid(), portfolio_id uuid, slot int, preset text, status text, preview_id uuid);
    create table preview_ledger(id uuid primary key, email text unique, ip_hash text, series text, preset text, resolution text, storage_path text, unlocked_at timestamptz);`
  const sql061 = fs.readFileSync('supabase/migrations/061_gift_generation_versions.sql', 'utf8')
  const without = async (upTo: string[]) => {
    const db = new PGlite(); await db.exec(setup); for (const m of upTo) await db.exec(fs.readFileSync(`supabase/migrations/${m}.sql`, 'utf8'))
    return db
  }
  // no 059 at all
  const d0 = await without(MIGRATIONS.slice(0, MIGRATIONS.indexOf('059_gift_generation_ledger')))
  try { await expect(d0.exec(sql061)).rejects.toThrow(/061 requires 059/) } finally { await d0.close() }
  // 059 but not 060: the function is left exactly as 059 made it
  const d1 = await without(MIGRATIONS.slice(0, MIGRATIONS.indexOf('060_gift_selected_effects')))
  try {
    const before = (await d1.query(`select md5(prosrc) m from pg_proc where proname = 'gift_reserve_generation'`)).rows[0].m
    await expect(d1.exec(sql061)).rejects.toThrow(/061 requires 060/)
    expect((await d1.query(`select md5(prosrc) m from pg_proc where proname = 'gift_reserve_generation'`)).rows[0].m).toBe(before)
  } finally { await d1.close() }
  // the whole chain in order, then 061 twice
  const d2 = await without(MIGRATIONS)
  try {
    await d2.exec(sql061); await d2.exec(sql061)
    expect((await d2.query(`select count(*)::int n from pg_proc where proname = 'gift_reserve_generation'`)).rows[0].n).toBe(1)
    expect((await d2.query(`select prosrc like '%version_limit%' v from pg_proc where proname = 'gift_reserve_generation'`)).rows[0].v).toBe(true)
  } finally { await d2.close() }
}, 180000)
