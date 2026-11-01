// Forward migration tested on the existing 046–061 schema and populated generation rows.
import { it, expect } from 'vitest'
import { createRequire } from 'node:module'
import fs from 'node:fs'

const candidates = [process.env.PGLITE_PATH, '../../../../.temp/collection-sql-test/node_modules/@electric-sql/pglite', 'E:/Dev/_recovery-staging/pg046/node_modules/@electric-sql/pglite'].filter(Boolean) as string[]
let PGlite: any = null
for (const c of candidates) { try { PGlite = createRequire(process.cwd() + "/package.json")(c).PGlite; break } catch { /* try the next */ } }
const U1 = '10000000-0000-4000-8000-000000000001'
const key = (n: number | string) => `ver-key-${String(n).padStart(4, '0')}`
const MIGRATIONS = ['046_print_upscale_jobs', '047_gift_wizard_sessions', '048_gift_orders', '049_gift_composition_geometry', '050_gift_previews_before_purchase', '051_gift_session_rate_limit', '052_gift_composition_repair', '055_gift_composition_jobs', '056_gift_final_approval', '057_gift_collection_entrance', '058_gift_preview_generation_record', '059_gift_generation_ledger', '060_gift_selected_effects']

it.skipIf(!PGlite)('062 upgrades populated 061 safely, scopes six slots, preserves replay and permissions',async()=>{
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
    const reserve = (s: string, k: string, geometry = 'a667', caps: number[] = [100, 100, 100, 100], product = 'fine_art:12x18') => q('select * from gift_reserve_generation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [s, U1, k, product, geometry, '2:3', ...caps, 10])
    await db.exec(fs.readFileSync('supabase/migrations/061_gift_generation_versions.sql','utf8'))
    const s=await mk('six-version-photo');await q('select gift_choose_effect($1,$2,$3)',[s,U1,'bronze'])
    const ids=[];for(const n of [1,2,3])ids.push((await reserve(s,key(n)))[0].o_generation_id)
    const before=JSON.stringify(await q('select * from gift_generations order by id'))
    const migration=fs.readFileSync('supabase/migrations/062_gift_six_versions.sql','utf8')
    await db.exec(migration)
    expect(JSON.stringify(await q('select * from gift_generations order by id'))).toBe(before)
    for(const n of [4,5,6])ids.push((await reserve(s,key(n)))[0].o_generation_id)
    expect((await reserve(s,key(2)))[0]).toMatchObject({o_reused:true,o_generation_id:ids[1]})
    await expect(reserve(s,key(7))).rejects.toThrow(/version_limit/)
    await q('select * from gift_claim_generation($1,$2)',[ids[0],U1]);await q('select gift_fail_generation($1,$2,$3)',[ids[0],U1,'failed'])
    await reserve(s,key(8));await expect(reserve(s,key(1))).rejects.toThrow(/version_limit/)
    await reserve(s,key(9),'a667',[100,100,100,100],'premium:12x18')
    await q('select gift_choose_effect($1,$2,$3)',[s,U1,'silver']);await reserve(s,key(10))
    await q('select gift_choose_effect($1,$2,$3)',[s,U1,'bronze']);await expect(reserve(s,key(11))).rejects.toThrow(/version_limit/)
    expect((await q("select count(*)::int n from pg_proc where proname='gift_reserve_generation'"))[0].n).toBe(1)
    for(const role of ['anon','authenticated']){
      await db.exec('set role '+role);await expect(reserve(s,key('role'))).rejects.toThrow(/permission denied/);await db.exec('reset role')
    }
    const final=JSON.stringify(await q('select * from gift_generations order by id'));await db.exec(migration)
    expect(JSON.stringify(await q('select * from gift_generations order by id'))).toBe(final)
  }finally{await db.close()}
},120000)
