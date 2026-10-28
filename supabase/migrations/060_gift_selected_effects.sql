-- 060: LEGACY GIFT BATCHES GENERATE ONLY THE EFFECTS THE CUSTOMER SELECTED (1 to 6), and the allowances are counted in PREVIEWS.
--
-- NOT APPLIED. Requires 047 to 059. Additive columns and one new table; new functions; the two functions the DEPLOYED code calls are kept and now TRANSLATE to the new ones.
-- Existing sessions, batches, previews, packs, free grants, orders and compositions keep their meaning: every existing batch is six previews and stays six, every paid pack keeps its six
-- units, and a pack that was consumed stays fully consumed. Nothing here updates print_orders, entitlements, portfolios or credits.
--
-- THE RULE
--   * A request names 1 to 6 effects and generates exactly those. The server no longer adds effects to reach six, and spends nothing for the ones it did not generate.
--   * ALLOWANCE IS COUNTED IN PREVIEWS. 12 free per session (two sets of six, as before), then $2.99 buys 6 more. A request for 3 effects uses 3; the other 9 free (or the other
--     3 of a pack) are still there after a refresh, a new session of the same photograph (within the account caps) and any later request.
--   * A request is funded free-first, then from the account's paid packs, oldest first; it may be split across them. If the account cannot cover ALL of it, the request is
--     refused (payment_required) and NOTHING is spent: it is never trimmed to what happens to be left.
--   * The account caps from 050 are kept, now in previews (the old numbers times six): 12 per photograph, 36 per 24 hours, 120 in total. One advisory lock now
--     serialises every allowance decision of one account, so two sessions (or a batch and a generation) cannot both take the last of it.
--
-- TWO GENERATIONS OF CALLER, ONE SCRIPT, NO GAP
--   OLD callers (the code deployed before this change) call gift_reserve_batch and gift_free_status with p_session_cap, p_photo_cap, p_24h_cap and p_total_cap in BATCHES, and always send six
--   effects. Those two functions are NOT dropped or renamed: their signature, parameter names, defaults (2, 2, 6, 20) and result columns are exactly 050's, so a deployed build never finds
--   its function missing, before, during or after this script. Their bodies now translate, explicitly: caps x 6 = previews, "a free batch is available" = at least six previews are left,
--   "batches used" = previews used / 6 rounded up, and a reservation is the new gift_reserve_previews of the same six effects. Old and new callers therefore draw on ONE balance.
--   NEW callers (the code in this change) call gift_reserve_previews, gift_free_previews and gift_allowance, whose caps are named p_*_previews. They have different NAMES from the old
--   functions, so no call can resolve to the wrong one (PostgREST picks by function name and argument names; each name here has exactly one definition). A database that has not run this
--   script has none of the new names, so the new code is refused there instead of reading preview caps as batch caps (12 free batches): it fails closed.
--
-- WHAT CHANGES
--   gift_batches.free_units, paid_units   how many of the batch's previews came from the free allowance and from packs (free + paid = number of effects). Existing batches: free
--                                         batches are 6 free, paid batches are 6 paid.
--   gift_batches effects check            free and paid batches hold 1 to 6 effects (collection and generation batches still exactly 1). Replaces the _057/_059 checks.
--   gift_free_grants.units                previews a grant covers. Existing rows (one per old free batch) are 6; generation grants are 1.
--   gift_pack_draws (new)                 previews taken from a pack by a batch. Existing consumed packs are backfilled as one draw of all their units. A draw outlives its batch,
--                                         so deleting a session never gives a purchased preview back.
--   gift_pack_remaining(pack, except)     units - generations (not failed) - draws: the ONE definition of what a pack still holds.
--   gift_free_counts, gift_free_previews, gift_reserve_previews, gift_allowance   NEW (see above).
--   gift_free_status, gift_reserve_batch  KEPT with the same signature and result, now translating to the new ones.
--   three triggers (gift_batches_fill_units, gift_free_grants_fill_units, gift_pack_consumed_draw)  complete a row written by an old function body that was still running at the cut-over.
--   gift_generation_slot / reserve_generation / fail_generation / generation_status   REPLACED from 059 (same signatures and results) so the product-first flow and the batches share one
--                                         pack balance. The only differences from 059 are the pack arithmetic (via gift_pack_remaining), the account lock, and that a failed generation
--                                         reopens a pack whenever it has anything left (consumed_batch_id no longer decides that; the draws do). The free-generation counting is UNCHANGED.
-- Re-running 059 after this would put its older generation function bodies back: re-run 060 (it is idempotent). Re-running 060 never changes a row.
--
-- ORDER OF THE STATEMENTS is part of the design. Run the whole file in ONE execution (the SQL editor runs it as one transaction, so no other session sees a half-applied state). If it is
-- ever run statement by statement, every step is still safe for a deployed old build: columns have defaults, new objects are only added, the old functions change body in one statement each,
-- and the constraints that need the new columns are added last, after a catch-up for any row an old caller wrote in between.

-- 1. Additive: columns and the draws table. Existing rows are backfilled once.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_batches' and column_name = 'free_units') then
    alter table public.gift_batches add column free_units int not null default 0 check (free_units >= 0);
    alter table public.gift_batches add column paid_units int not null default 0 check (paid_units >= 0);
    update public.gift_batches set free_units = cardinality(effect_ids) where kind = 'free';
    update public.gift_batches set paid_units = cardinality(effect_ids) where kind = 'paid';
  end if;
end $$;

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_free_grants' and column_name = 'units') then
    alter table public.gift_free_grants add column units int not null default 1 check (units >= 1);
    update public.gift_free_grants set units = 6 where generation_id is null;          -- the rows written by the six-preview batches
  end if;
end $$;

-- Previews taken from a pack. The draw keeps its pack when the batch is deleted: a purchased preview that was generated stays spent.
do $$ begin
  if to_regclass('public.gift_pack_draws') is null then
    create table public.gift_pack_draws (
      id          uuid primary key default gen_random_uuid(),
      pack_id     uuid not null references public.gift_preview_packs(id),
      batch_id    uuid references public.gift_batches(id) on delete set null,
      units       int  not null check (units >= 1),
      created_at  timestamptz not null default now()
    );
    -- Packs consumed by a six-preview batch (047, 048, 050) were consumed whole.
    insert into public.gift_pack_draws(pack_id, batch_id, units)
      select p.id, (select b.id from public.gift_batches b where b.id = p.consumed_batch_id), p.units from public.gift_preview_packs p where p.consumed_batch_id is not null;
  end if;
end $$;
create index if not exists gift_pack_draws_pack_idx on public.gift_pack_draws(pack_id);
create unique index if not exists gift_pack_draws_batch_pack_idx on public.gift_pack_draws(batch_id, pack_id) where batch_id is not null;
alter table public.gift_pack_draws enable row level security;
revoke all on public.gift_pack_draws from anon, authenticated;
grant select, insert, update, delete on public.gift_pack_draws to service_role;

-- Stragglers. A call of an OLD function body that started before this script committed can finish after it (it was waiting for a table lock), and writes a row the way the old body did: no
-- units on the batch, a grant of one, a pack marked consumed with no draw. These three triggers complete such a row exactly as the translating functions would have written it, so a request
-- in flight at the cut-over is neither refused nor miscounted. New callers always write all three themselves, so for them each trigger changes nothing. (They can be dropped once no build
-- older than this change is deployed.)
create or replace function public.gift_batches_fill_units() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'free' and new.free_units + new.paid_units = 0 then new.free_units := cardinality(new.effect_ids);
  elsif new.kind = 'paid' and new.free_units + new.paid_units = 0 then new.paid_units := cardinality(new.effect_ids);
  end if;
  return new;
end $$;
drop trigger if exists gift_batches_fill_units on public.gift_batches;
create trigger gift_batches_fill_units before insert on public.gift_batches for each row execute function public.gift_batches_fill_units();

create or replace function public.gift_free_grants_fill_units() returns trigger language plpgsql security definer set search_path = public as $$
declare u int;
begin
  if new.batch_id is not null then
    select b.free_units into u from public.gift_batches b where b.id = new.batch_id;
    if found and u > 0 then new.units := u; end if;
  end if;
  return new;
end $$;
drop trigger if exists gift_free_grants_fill_units on public.gift_free_grants;
create trigger gift_free_grants_fill_units before insert on public.gift_free_grants for each row execute function public.gift_free_grants_fill_units();

create or replace function public.gift_pack_consumed_draw() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.consumed_batch_id is not null and old.consumed_batch_id is distinct from new.consumed_batch_id
     and not exists (select 1 from public.gift_pack_draws d where d.pack_id = new.id) then
    insert into public.gift_pack_draws(pack_id, batch_id, units) values (new.id, new.consumed_batch_id, new.units);          -- the old rule: a consumed pack was consumed whole
  end if;
  return null;
end $$;
drop trigger if exists gift_pack_consumed_draw on public.gift_preview_packs;
create trigger gift_pack_consumed_draw after update of consumed_batch_id on public.gift_preview_packs for each row execute function public.gift_pack_consumed_draw();
revoke all on function public.gift_batches_fill_units(), public.gift_free_grants_fill_units(), public.gift_pack_consumed_draw() from public, anon, authenticated;

-- 2. What a pack still holds: its units, less every generation that is not failed (p_exclude = one being re-reserved) and every draw.
create or replace function public.gift_pack_remaining(p_pack uuid, p_exclude uuid default null)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, p.units
    - (select count(*) from public.gift_generations g where g.pack_id = p.id and g.status <> 'failed' and g.id is distinct from p_exclude)::int
    - (select coalesce(sum(d.units), 0) from public.gift_pack_draws d where d.pack_id = p.id)::int)
  from public.gift_preview_packs p where p.id = p_pack
$$;
revoke all on function public.gift_pack_remaining(uuid, uuid) from public, anon, authenticated;
grant execute on function public.gift_pack_remaining(uuid, uuid) to service_role;

-- 3. NEW: the free allowance in previews. gift_free_counts is the one place the four counters are read; both generations of caller go through it.
create or replace function public.gift_free_counts(p_session uuid, p_user uuid)
returns table (o_session_used int, o_photo_used int, o_day_used int, o_life_used int)
language plpgsql stable security definer set search_path = public as $$
declare s public.gift_sessions;
begin
  select * into s from public.gift_sessions where id = p_session;
  if not found or s.user_id <> p_user then raise exception 'session_not_found'; end if;
  return query select
    (select coalesce(sum(b.free_units), 0)::int from public.gift_batches b where b.session_id = p_session and b.kind in ('free', 'paid')),
    (select coalesce(sum(g.units), 0)::int from public.gift_free_grants g where g.user_id = p_user and g.source_sha256 = s.source_sha256),
    (select coalesce(sum(g.units), 0)::int from public.gift_free_grants g where g.user_id = p_user and g.created_at > now() - interval '24 hours'),
    (select coalesce(sum(g.units), 0)::int from public.gift_free_grants g where g.user_id = p_user);
end $$;
revoke all on function public.gift_free_counts(uuid, uuid) from public, anon, authenticated;
grant execute on function public.gift_free_counts(uuid, uuid) to service_role;

-- The free allowance of a session, in previews. Read-only. The reason is the first limit that is spent.
create or replace function public.gift_free_previews(p_session uuid, p_user uuid, p_session_previews int default 12, p_photo_previews int default 12, p_24h_previews int default 36, p_total_previews int default 120)
returns table (o_available boolean, o_used_in_session int, o_reason text, o_remaining int, o_total int)
language plpgsql stable security definer set search_path = public as $$
declare c record; rem int; why text;
begin
  select * into c from public.gift_free_counts(p_session, p_user);
  rem := greatest(0, least(p_session_previews - c.o_session_used, p_photo_previews - c.o_photo_used, p_24h_previews - c.o_day_used, p_total_previews - c.o_life_used));
  why := case when rem > 0 then null when c.o_session_used >= p_session_previews then 'session_limit' when c.o_photo_used >= p_photo_previews then 'photo_limit'
              when c.o_day_used >= p_24h_previews then 'daily_limit' else 'lifetime_limit' end;
  return query select rem > 0, c.o_session_used, why, rem, p_session_previews;
end $$;
revoke all on function public.gift_free_previews(uuid, uuid, int, int, int, int) from public, anon, authenticated;
grant execute on function public.gift_free_previews(uuid, uuid, int, int, int, int) to service_role;

-- Everything the customer has left, in one read: the free previews of this session and the previews in the account's unused packs.
create or replace function public.gift_allowance(p_session uuid, p_user uuid, p_session_previews int default 12, p_photo_previews int default 12, p_24h_previews int default 36, p_total_previews int default 120)
returns table (o_free_total int, o_free_used int, o_free_remaining int, o_reason text, o_paid_remaining int, o_paid_packs int)
language plpgsql stable security definer set search_path = public as $$
declare f record; paid int; packs int;
begin
  select * into f from public.gift_free_previews(p_session, p_user, p_session_previews, p_photo_previews, p_24h_previews, p_total_previews);
  select coalesce(sum(r), 0)::int, count(*) filter (where r > 0)::int into paid, packs
    from (select public.gift_pack_remaining(p.id) as r from public.gift_preview_packs p where p.user_id = p_user and p.status = 'paid') t;
  return query select f.o_total, f.o_used_in_session, f.o_remaining, f.o_reason, paid, packs;
end $$;
revoke all on function public.gift_allowance(uuid, uuid, int, int, int, int) from public, anon, authenticated;
grant execute on function public.gift_allowance(uuid, uuid, int, int, int, int) to service_role;

-- 4. NEW: reserve a batch of exactly the selected effects.
create or replace function public.gift_reserve_previews(p_session uuid, p_user uuid, p_key text, p_effects text[], p_session_previews int default 12, p_photo_previews int default 12, p_24h_previews int default 36, p_total_previews int default 120)
returns table (o_batch_id uuid, o_batch_index int, o_kind text, o_reused boolean, o_free_units int, o_paid_units int)
language plpgsql security definer set search_path = public as $$
declare
  s public.gift_sessions; o record; existing public.gift_batches; fs record; pk record;
  n int; cnt int; v_free int; v_paid int; v_left int; v_take int; avail int; v_pack uuid; v_batch uuid; i int;
begin
  select * into s from public.gift_sessions where id = p_session for update;
  if not found or s.user_id <> p_user then raise exception 'session_not_found'; end if;
  if s.status <> 'active' or (s.expires_at < now() and s.pinned_at is null) then raise exception 'session_expired'; end if;

  select * into existing from public.gift_batches where session_id = p_session and idempotency_key = p_key;
  if found then
    return query select existing.id, existing.batch_index, existing.kind, true, existing.free_units, existing.paid_units;
    return;
  end if;

  if s.refunded_at is not null then raise exception 'order_refunded'; end if;
  if s.refund_requested_at is not null then raise exception 'refund_pending'; end if;
  if s.order_id is not null then
    select status::text as status into o from public.print_orders where id = s.order_id;
    if found and o.status not in ('created', 'awaiting_artwork', 'cancelled') then raise exception 'order_not_awaiting_artwork'; end if;
  end if;

  cnt := coalesce(cardinality(p_effects), 0);
  if cnt < 1 or cnt > 6 or (select count(distinct e) from unnest(p_effects) e) <> cnt then raise exception 'invalid_effect_selection'; end if;
  if exists (select 1 from public.gift_previews gp where gp.session_id = p_session and gp.effect_id = any (p_effects)) then
    raise exception 'effect_already_used';
  end if;
  if exists (select 1 from public.gift_previews gp where gp.session_id = p_session and gp.status <> 'ready') then
    raise exception 'previous_batch_incomplete';
  end if;

  -- One decision at a time per account: the caps and the pack balances span sessions, so the session lock alone is not enough.
  perform pg_advisory_xact_lock(hashtextextended('gift_allowance:' || p_user::text, 0));
  select * into fs from public.gift_free_previews(p_session, p_user, p_session_previews, p_photo_previews, p_24h_previews, p_total_previews);
  v_free := least(cnt, fs.o_remaining);
  v_paid := cnt - v_free;
  if v_paid > 0 then
    select coalesce(sum(public.gift_pack_remaining(p.id)), 0)::int into avail from public.gift_preview_packs p where p.user_id = p_user and p.status = 'paid';
    if avail < v_paid then raise exception 'payment_required'; end if;          -- all or nothing: the request is never trimmed to what is left
    select p.id into v_pack from public.gift_preview_packs p
      where p.user_id = p_user and p.status = 'paid' and public.gift_pack_remaining(p.id) > 0 order by p.paid_at, p.id limit 1;
  end if;

  select coalesce(max(batch_index), 0) into n from public.gift_batches where session_id = p_session;
  insert into public.gift_batches(session_id, user_id, batch_index, kind, pack_id, idempotency_key, effect_ids, free_units, paid_units)
    values (p_session, p_user, n + 1, case when v_paid > 0 then 'paid' else 'free' end, v_pack, p_key, p_effects, v_free, v_paid) returning id into v_batch;
  for i in 1..cnt loop
    insert into public.gift_previews(batch_id, session_id, slot, effect_id) values (v_batch, p_session, i, p_effects[i]);
  end loop;

  if v_free > 0 then
    insert into public.gift_free_grants(user_id, source_sha256, session_id, batch_id, units) values (p_user, s.source_sha256, p_session, v_batch, v_free);
  end if;
  if v_paid > 0 then
    v_left := v_paid;
    for pk in select p.id, public.gift_pack_remaining(p.id) as r from public.gift_preview_packs p
               where p.user_id = p_user and p.status = 'paid' order by p.paid_at, p.id for update of p
    loop
      exit when v_left <= 0;
      if pk.r <= 0 then continue; end if;
      v_take := least(pk.r, v_left);
      insert into public.gift_pack_draws(pack_id, batch_id, units) values (pk.id, v_batch, v_take);
      v_left := v_left - v_take;
      if pk.r - v_take <= 0 then
        update public.gift_preview_packs set status = 'consumed', consumed_at = now(), consumed_batch_id = v_batch where id = pk.id;
      end if;
    end loop;
  end if;

  update public.gift_sessions set last_activity_at = now(),
    expires_at = least(created_at + interval '30 days', greatest(expires_at, now() + interval '7 days')) where id = p_session and pinned_at is null;
  update public.gift_sessions set last_activity_at = now() where id = p_session and pinned_at is not null;
  return query select v_batch, n + 1, case when v_paid > 0 then 'paid' else 'free' end, false, v_free, v_paid;
end $$;
revoke all on function public.gift_reserve_previews(uuid, uuid, text, text[], int, int, int, int) from public, anon, authenticated;
grant execute on function public.gift_reserve_previews(uuid, uuid, text, text[], int, int, int, int) to service_role;

-- 5. KEPT for the deployed code: 050's signature, parameter names, defaults and result columns, unchanged. Caps arrive in BATCHES and are multiplied by six (a batch is six previews). The old
--    callers always send exactly six effects, and the old rule that they must is kept. One statement each, so the swap is instant. (create or replace: the grants stay.)
create or replace function public.gift_reserve_batch(p_session uuid, p_user uuid, p_key text, p_effects text[], p_session_cap int default 2, p_photo_cap int default 2, p_24h_cap int default 6, p_total_cap int default 20)
returns table (o_batch_id uuid, o_batch_index int, o_kind text, o_reused boolean)
language plpgsql security definer set search_path = public as $$
declare r record; b constant int := 6;
begin
  if p_effects is null or cardinality(p_effects) <> b or (select count(distinct e) from unnest(p_effects) e) <> b then
    raise exception 'six_distinct_effects_required';
  end if;
  select * into r from public.gift_reserve_previews(p_session, p_user, p_key, p_effects, p_session_cap * b, p_photo_cap * b, p_24h_cap * b, p_total_cap * b);
  return query select r.o_batch_id, r.o_batch_index, r.o_kind, r.o_reused;
end $$;

create or replace function public.gift_free_status(p_session uuid, p_user uuid, p_session_cap int default 2, p_photo_cap int default 2, p_24h_cap int default 6, p_total_cap int default 20)
returns table (o_available boolean, o_used_in_session int, o_reason text)
language plpgsql stable security definer set search_path = public as $$
declare c record; b constant int := 6;
begin
  select * into c from public.gift_free_counts(p_session, p_user);
  return query select
    least(p_session_cap * b - c.o_session_used, p_photo_cap * b - c.o_photo_used, p_24h_cap * b - c.o_day_used, p_total_cap * b - c.o_life_used) >= b,      -- a whole free batch (six previews) is still there
    ceil(c.o_session_used::numeric / b)::int,                                                                                                           -- free batches used, rounded up
    case when p_session_cap * b - c.o_session_used < b then 'session_limit'
         when p_photo_cap * b - c.o_photo_used < b then 'photo_limit'
         when p_24h_cap * b - c.o_day_used < b then 'daily_limit'
         when p_total_cap * b - c.o_life_used < b then 'lifetime_limit' end;
end $$;
revoke all on function public.gift_reserve_batch(uuid, uuid, text, text[], int, int, int, int) from public, anon, authenticated;
revoke all on function public.gift_free_status(uuid, uuid, int, int, int, int) from public, anon, authenticated;
grant execute on function public.gift_reserve_batch(uuid, uuid, text, text[], int, int, int, int) to service_role;
grant execute on function public.gift_free_status(uuid, uuid, int, int, int, int) to service_role;

-- 6. The product-first generation functions of 059 (same signatures and results), with the shared pack arithmetic (see the header).
create or replace function public.gift_generation_slot(p_session uuid, p_user uuid, p_exclude uuid, p_session_cap int default 6, p_photo_cap int default 6, p_24h_cap int default 18, p_total_cap int default 60)
returns table (o_kind text, o_pack uuid)
language plpgsql security definer set search_path = public as $$
declare s public.gift_sessions; used int; v_pack uuid; nil uuid := '00000000-0000-0000-0000-000000000000';
begin
  select * into s from public.gift_sessions where id = p_session;
  if not found or s.user_id <> p_user then raise exception 'session_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('gift_allowance:' || p_user::text, 0));
  select count(*) into used from public.gift_generations where session_id = p_session and kind = 'free' and status <> 'failed' and id <> coalesce(p_exclude, nil);
  if used < p_session_cap
     and (select count(*) from public.gift_free_grants where user_id = p_user and source_sha256 = s.source_sha256 and generation_id is distinct from p_exclude) < p_photo_cap
     and (select count(*) from public.gift_free_grants where user_id = p_user and created_at > now() - interval '24 hours' and generation_id is distinct from p_exclude) < p_24h_cap
     and (select count(*) from public.gift_free_grants where user_id = p_user and generation_id is distinct from p_exclude) < p_total_cap then
    return query select 'free'::text, null::uuid; return;
  end if;
  select p.id into v_pack from public.gift_preview_packs p
    where p.user_id = p_user and p.status = 'paid'
      and public.gift_pack_remaining(p.id, p_exclude) > 0
    order by p.paid_at, p.id limit 1 for update of p skip locked;
  if v_pack is null then raise exception 'payment_required'; end if;
  return query select 'paid'::text, v_pack;
end $$;


create or replace function public.gift_reserve_generation(p_session uuid, p_user uuid, p_key text, p_product text, p_geometry text, p_aspect text,
  p_session_cap int default 6, p_photo_cap int default 6, p_24h_cap int default 18, p_total_cap int default 60, p_max_inflight int default 2)
returns table (o_generation_id uuid, o_kind text, o_reused boolean, o_status text)
language plpgsql security definer set search_path = public as $$
declare s public.gift_sessions; o record; g public.gift_generations; eff text; k record; inflight int; new_id uuid;
begin
  select * into s from public.gift_sessions where id = p_session for update;
  if not found or s.user_id <> p_user then raise exception 'session_not_found'; end if;
  if s.status <> 'active' or (s.expires_at < now() and s.pinned_at is null) then raise exception 'session_expired'; end if;
  if s.flow <> 'generations' and s.collection_preview_id is null then raise exception 'flow_not_generations'; end if;
  if s.refunded_at is not null then raise exception 'order_refunded'; end if;
  if s.refund_requested_at is not null then raise exception 'refund_pending'; end if;
  if s.order_id is not null then
    select status::text as status into o from public.print_orders where id = s.order_id;
    if found and o.status not in ('created', 'awaiting_artwork', 'cancelled') then raise exception 'order_not_awaiting_artwork'; end if;
  end if;
  if s.artwork_preview_id is null then raise exception 'effect_not_chosen'; end if;
  select gp.effect_id into eff from public.gift_previews gp where gp.id = s.artwork_preview_id;
  if p_key is null or length(p_key) not between 8 and 80 then raise exception 'invalid_idempotency_key'; end if;

  select * into g from public.gift_generations where session_id = p_session and idempotency_key = p_key;
  if found then
    if g.status = 'failed' then                                   -- a retry of a failed one: it must find a slot again (a failure released its own)
      select * into k from public.gift_generation_slot(p_session, p_user, g.id, p_session_cap, p_photo_cap, p_24h_cap, p_total_cap);
      update public.gift_generations set status = 'pending', kind = k.o_kind, pack_id = k.o_pack, error = null, lease_until = null, updated_at = now() where id = g.id;
      if k.o_kind = 'free' then insert into public.gift_free_grants(user_id, source_sha256, session_id, generation_id) values (p_user, s.source_sha256, p_session, g.id); end if;
      if k.o_pack is not null and public.gift_pack_remaining(k.o_pack) <= 0 then update public.gift_preview_packs set status = 'consumed', consumed_at = now() where id = k.o_pack; end if;
      return query select g.id, k.o_kind, true, 'pending'::text; return;
    end if;
    return query select g.id, g.kind, true, g.status; return;
  end if;

  select count(*) into inflight from public.gift_generations where session_id = p_session and (status = 'pending' or (status = 'generating' and lease_until > now()));
  if inflight >= p_max_inflight then raise exception 'generation_in_progress'; end if;

  select * into k from public.gift_generation_slot(p_session, p_user, null, p_session_cap, p_photo_cap, p_24h_cap, p_total_cap);
  insert into public.gift_generations(session_id, user_id, anchor_id, effect_id, product_id, geometry_key, aspect, kind, pack_id, idempotency_key)
    values (p_session, p_user, s.artwork_preview_id, eff, p_product, p_geometry, p_aspect, k.o_kind, k.o_pack, p_key) returning id into new_id;
  if k.o_kind = 'free' then insert into public.gift_free_grants(user_id, source_sha256, session_id, generation_id) values (p_user, s.source_sha256, p_session, new_id); end if;
  if k.o_pack is not null and public.gift_pack_remaining(k.o_pack) <= 0 then update public.gift_preview_packs set status = 'consumed', consumed_at = now() where id = k.o_pack; end if;
  update public.gift_sessions set last_activity_at = now(),
    expires_at = least(created_at + interval '30 days', greatest(expires_at, now() + interval '7 days')) where id = p_session and pinned_at is null;
  update public.gift_sessions set last_activity_at = now() where id = p_session and pinned_at is not null;
  return query select new_id, k.o_kind, false, 'pending'::text;
end $$;


create or replace function public.gift_fail_generation(p_gen uuid, p_user uuid, p_error text)
returns void language plpgsql security definer set search_path = public as $$
declare g public.gift_generations;
begin
  update public.gift_generations set status = 'failed', lease_until = null, error = left(coalesce(p_error, 'generation_failed'), 200), updated_at = now()
   where id = p_gen and user_id = p_user and status <> 'ready' returning * into g;
  if not found then return; end if;
  delete from public.gift_free_grants where generation_id = g.id;       -- a generation that was never delivered is not counted
  if g.pack_id is not null then       -- the unit goes back, and a pack that now has anything left is usable again (the draws, not consumed_batch_id, say what is spent)
    update public.gift_preview_packs set status = 'paid', consumed_at = null where id = g.pack_id and status = 'consumed' and public.gift_pack_remaining(g.pack_id) > 0;
  end if;
end $$;


create or replace function public.gift_generation_status(p_session uuid, p_user uuid, p_session_cap int default 6, p_photo_cap int default 6, p_24h_cap int default 18, p_total_cap int default 60)
returns table (o_free_used int, o_free_available boolean, o_reason text, o_paid_units int)
language plpgsql security definer set search_path = public as $$
declare s public.gift_sessions; used int; paid int;
begin
  select * into s from public.gift_sessions where id = p_session;
  if not found or s.user_id <> p_user then raise exception 'session_not_found'; end if;
  select count(*) into used from public.gift_generations where session_id = p_session and kind = 'free' and status <> 'failed';
  select coalesce(sum(public.gift_pack_remaining(p.id)), 0)::int into paid
    from public.gift_preview_packs p where p.user_id = p_user and p.status = 'paid';
  if used >= p_session_cap then return query select used, false, 'session_limit'::text, paid; return; end if;
  if (select count(*) from public.gift_free_grants where user_id = p_user and source_sha256 = s.source_sha256) >= p_photo_cap then return query select used, false, 'photo_limit'::text, paid; return; end if;
  if (select count(*) from public.gift_free_grants where user_id = p_user and created_at > now() - interval '24 hours') >= p_24h_cap then return query select used, false, 'daily_limit'::text, paid; return; end if;
  if (select count(*) from public.gift_free_grants where user_id = p_user) >= p_total_cap then return query select used, false, 'lifetime_limit'::text, paid; return; end if;
  return query select used, true, null::text, paid;
end $$;


-- 7. Catch-up, then the constraints that need the new columns. By now no caller reaches an old function body, so nothing can write a row the catch-up misses. Every statement is idempotent:
--    it only touches rows that an old build wrote with the column defaults (free + paid = 0, a grant of one for a whole batch, a consumed pack with no draw).
update public.gift_batches set free_units = cardinality(effect_ids) where kind = 'free' and free_units + paid_units = 0;
update public.gift_batches set paid_units = cardinality(effect_ids) where kind = 'paid' and free_units + paid_units = 0;
update public.gift_free_grants g set units = b.free_units from public.gift_batches b where g.batch_id = b.id and b.kind in ('free', 'paid') and g.units <> b.free_units and b.free_units > 0;
insert into public.gift_pack_draws(pack_id, batch_id, units)
  select p.id, (select b.id from public.gift_batches b where b.id = p.consumed_batch_id), p.units from public.gift_preview_packs p
   where p.consumed_batch_id is not null and not exists (select 1 from public.gift_pack_draws d where d.pack_id = p.id);

alter table public.gift_batches drop constraint if exists gift_batches_effects_check_057;
alter table public.gift_batches drop constraint if exists gift_batches_effects_check_059;
alter table public.gift_batches drop constraint if exists gift_batches_effects_check_060;
alter table public.gift_batches add constraint gift_batches_effects_check_060
  check ((kind in ('collection', 'generation') and cardinality(effect_ids) = 1) or (kind in ('free', 'paid') and cardinality(effect_ids) between 1 and 6));
alter table public.gift_batches drop constraint if exists gift_batches_funding_check_060;
alter table public.gift_batches add constraint gift_batches_funding_check_060
  check (kind not in ('free', 'paid') or (free_units + paid_units = cardinality(effect_ids) and (kind = 'paid') = (paid_units > 0)));

-- The API layer reloads its function list.
notify pgrst, 'reload schema';
