// Real, disposable PostgreSQL (PGlite WASM), not a SQL mock or remote database.
// Install only in .temp: npm install --prefix .temp/pg-harness --no-save --package-lock=false --ignore-scripts @electric-sql/pglite@0.3.14
// Run: node --test test/beta-migration-069-postgres.test.mjs
import { PGlite } from '../.temp/pg-harness/node_modules/@electric-sql/pglite/dist/index.js'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
const migration = readFileSync(new URL('../supabase/migrations/069_beta_studio_portfolios.sql',import.meta.url),'utf8')
const old = readFileSync(new URL('../supabase/migrations/048_gift_orders.sql',import.meta.url),'utf8')
const oldConstraint = old.slice(old.indexOf('alter table public.portfolios add constraint portfolios_origin_purchase_check'),old.indexOf('\nalter table public.gift_sessions')).trim()
const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222'
const signature = 'public.beta_create_studio_portfolio(uuid,uuid,text,text[],text,text,text,text,boolean)'
// Foundational studio schema predates the checked-in migrations. This fixture
// models only the columns/keys/roles exercised here; it is not a Supabase clone.
async function fixture(db) {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    insert into auth.users values ('${U1}'),('${U2}');
    create table public.portfolios(id uuid primary key default gen_random_uuid(), purchase_id uuid,
      user_id uuid not null references auth.users, series text not null, size integer not null check(size in (1,4,8,16)),
      status text not null, free_unlocks integer not null, source_image text, composition jsonb,
      delivery text not null, pose text, framing text, aspect_ratio text, subject text, origin text not null default 'discovery');
    create table public.portfolio_items(id uuid primary key default gen_random_uuid(),
      portfolio_id uuid not null references portfolios, slot integer not null, preset text not null,
      status text not null, unique(portfolio_id,slot));
    grant usage on schema public to anon,authenticated,service_role;
    grant select on public.portfolios,public.portfolio_items to authenticated,service_role;
    ${oldConstraint}
    insert into portfolios(user_id,purchase_id,series,size,status,free_unlocks,delivery,origin)
      values ('${U1}',gen_random_uuid(),'portraits',1,'ready',0,'purchased','discovery'),
             ('${U1}',null,'pets',1,'ready',0,'preview','foyer'),
             ('${U1}',null,'groups',1,'ready',0,'preview','gift');`)
}
const call = (db,id,patch={}) => {
  const p = { user:U1,series:'portraits',effects:['bronze'],source:'photo',pose:null,aspect:'4:3',subject:null,skip:false,...patch }
  return db.query('select beta_create_studio_portfolio($1,$2,$3,$4,$5,$6,$7,$8,$9) id',[id,p.user,p.series,p.effects,p.source,p.pose,p.aspect,p.subject,p.skip])
}
test('069 executes on PostgreSQL: atomic creation, authorization, replay and data preservation', async t => {
  const db = new PGlite()
  try {
    await fixture(db)
    const before = (await db.query('select * from portfolios order by id')).rows
    await db.exec(migration)
    assert.deepEqual((await db.query('select * from portfolios order by id')).rows,before)
    console.log((await db.query('select version()')).rows[0])
    await t.test('browser roles cannot execute the privileged function or insert beta records',async()=>{
      for (const role of ['anon','authenticated']) {
        await db.exec(`set role ${role}`)
        await assert.rejects(call(db,randomUUID()),/permission denied/)
        await assert.rejects(db.query("insert into portfolios(id) values ($1)",[randomUUID()]),/permission denied/)
        await db.exec('reset role')
      }
      const rows = (await db.query(`select has_function_privilege('service_role','${signature}','EXECUTE') allowed`)).rows
      assert.equal(rows[0].allowed,true)
    })
    await t.test('service role can create all three series at existing 1/4/8/16 sizes without purchases',async()=>{
      await db.exec('set role service_role')
      for (const series of ['portraits','pets','groups']) for (const size of [1,4,8,16]) {
        const id = randomUUID(); const effects = Array.from({length:size},(_,i)=>'effect_'+i)
        await call(db,id,{series,effects})
        const p = (await db.query('select * from portfolios where id=$1',[id])).rows[0]
        assert.equal(p.origin,'beta'); assert.equal(p.purchase_id,null); assert.equal(p.delivery,'preview'); assert.equal(p.free_unlocks,0)
        const items = (await db.query('select * from portfolio_items where portfolio_id=$1 order by slot',[id])).rows
        assert.deepEqual(items.map(i=>i.preset),effects)
      }
      await db.exec('reset role')
    })
    await t.test('repeated/concurrently submitted same key returns one portfolio and item set',async()=>{
      const id=randomUUID()
      const responses=await Promise.all(Array.from({length:8},()=>call(db,id)))
      assert.ok(responses.every(r=>r.rows[0].id===id))
      assert.equal((await db.query('select count(*)::int n from portfolio_items where portfolio_id=$1',[id])).rows[0].n,1)
      await assert.rejects(call(db,id,{user:U2}),/beta_request_conflict/)
      await assert.rejects(call(db,id,{effects:['stone']}),/beta_request_conflict/)
      await assert.rejects(call(db,id,{aspect:'1:1'}),/beta_request_conflict/)
      await assert.rejects(call(db,before[0].id),/beta_request_conflict/)
    })
    await t.test('invalid owner/input creates no portfolio; child insert failure rolls back parent',async()=>{
      for (const patch of [{user:null},{user:randomUUID()},{series:'halloween'},{effects:[]},{effects:['a','a','a','a']},{source:''}]) {
        const id=randomUUID(); await assert.rejects(call(db,id,patch),/beta_(owner_required|invalid_selection)/)
        assert.equal((await db.query('select count(*)::int n from portfolios where id=$1',[id])).rows[0].n,0)
      }
      await db.exec("alter table portfolio_items add constraint injected_failure check (preset <> 'forced-failure')")
      const id=randomUUID(); await assert.rejects(call(db,id,{effects:['forced-failure']}),/injected_failure/)
      assert.equal((await db.query('select count(*)::int n from portfolios where id=$1',[id])).rows[0].n,0)
      await db.exec('alter table portfolio_items drop constraint injected_failure')
    })
    await t.test('beta constraint rejects purchased delivery, unlocks, unsupported series and purchase references',async()=>{
      for (const [column,value] of [['delivery','purchased'],['free_unlocks',1],['series','halloween'],['purchase_id',randomUUID()]]) {
        const id=randomUUID(); await call(db,id)
        await assert.rejects(db.query(`update portfolios set ${column}=$1 where id=$2`,[value,id]),/portfolios_origin_purchase_check/)
      }
    })
    await t.test('existing paid/Foyer/Gift records survive and saved beta rows stay readable after creation is closed',async()=>{
      assert.deepEqual((await db.query("select * from portfolios where origin <> 'beta' order by id")).rows,before)
      // SQL schema does not own FREE_BETA_MODE. Closing is tested in the real
      // application route and shared worker; keeping these rows needs no DDL.
      assert.ok((await db.query("select count(*)::int n from portfolios where origin='beta'")).rows[0].n>0)
      const id=randomUUID()
      await db.query("insert into portfolios(id,user_id,purchase_id,series,size,status,free_unlocks,delivery,origin) values ($1,$2,$3,'portraits',4,'pending',1,'preview','discovery')",[id,U1,randomUUID()])
      await assert.rejects(db.query("insert into portfolios(user_id,series,size,status,free_unlocks,delivery,origin) values ($1,'portraits',4,'generating',0,'preview','discovery')",[U1]),/portfolios_origin_purchase_check/)
    })
    await t.test('re-running unapplied draft semantics leaves records intact',async()=>{
      const count=(await db.query('select count(*)::int n from portfolios')).rows[0].n
      await db.exec(migration)
      assert.equal((await db.query('select count(*)::int n from portfolios')).rows[0].n,count)
    })
  } finally { await db.close() }
})
test('missing prerequisite fails and rolls back without creating the function',async()=>{
  const db=new PGlite()
  try {
    await fixture(db); await db.exec('alter table portfolios drop constraint portfolios_origin_purchase_check')
    await assert.rejects(db.exec(migration),/does not exist/); await db.exec('rollback')
    assert.equal((await db.query("select to_regprocedure($1) fn",[signature])).rows[0].fn,null)
  } finally { await db.close() }
})
