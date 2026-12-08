-- 074: Sets, permanent progress and one complimentary creation per earned achievement. NOT APPLIED. Needs the owner's approval: Preview and Production share this database.
-- Adds three tables and one function, and widens ONE existing check constraint (portfolios_origin_purchase_check) by one new branch, origin = 'reward'.
-- Nothing existing is renamed, dropped (the constraint is replaced with the same branches plus the new one), or rewritten; no data changes.
-- Requires 048 and 069 (the constraint below restates their branches). Without these tables the app derives progress from finished artwork, writes nothing, and offers no reward creation.
-- Rollback (in this order): drop function public.reserve_set_reward(uuid,uuid,text,text,text,text,text,text,text);
--   drop table public.set_reward_redemptions; drop table public.set_awards; drop table public.set_progress;
--   then restore the 069 definition of portfolios_origin_purchase_check (only if no origin = 'reward' row exists).
begin;
set local lock_timeout = '5s';

-- Permanent progress. One row per qualifying slot and one per earned achievement, written by the server when artwork finishes (and when My Sets is read).
-- Deleting or expiring artwork never removes a row here, so an earned achievement is never revoked.
create table if not exists public.set_progress (
  user_id             uuid        not null references auth.users(id) on delete cascade,
  set_id              text        not null,
  edition             text        not null check (edition in ('portraits', 'pets', 'groups', 'cross')),
  family              text        not null,
  first_completed_at  timestamptz not null default now(),
  primary key (user_id, set_id, edition, family)
);

create table if not exists public.set_awards (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  set_id     text        not null,
  edition    text        not null check (edition in ('portraits', 'pets', 'groups', 'cross')),
  earned_at  timestamptz not null default now(),
  primary key (user_id, set_id, edition)
);

-- The single complimentary creation an earned achievement grants. 'reserved' when the request is accepted, 'redeemed' only when the artwork finishes;
-- a permanently failed generation deletes its reservation, so a failed creation never consumes the reward. The primary key makes a second claim impossible.
-- The award itself (set_awards) is untouched by redemption: the achievement stays earned.
create table if not exists public.set_reward_redemptions (
  user_id      uuid        not null references auth.users(id) on delete cascade,
  set_id       text        not null,
  edition      text        not null check (edition in ('portraits', 'pets', 'groups', 'cross')),
  status       text        not null check (status in ('reserved', 'redeemed')),
  portfolio_id uuid        not null unique,
  reserved_at  timestamptz not null default now(),
  redeemed_at  timestamptz,
  primary key (user_id, set_id, edition)
);

-- Server only: row level security with no policies, and no browser-role privileges.
alter table public.set_progress            enable row level security;
alter table public.set_awards              enable row level security;
alter table public.set_reward_redemptions  enable row level security;
revoke all on public.set_progress, public.set_awards, public.set_reward_redemptions from public, anon, authenticated;
grant select, insert on public.set_progress, public.set_awards to service_role;
grant select, insert, update, delete on public.set_reward_redemptions to service_role;

-- A reward creation is a portfolio of one with no purchase, like the beta studio's (069). Same branches as 069, plus 'reward'.
alter table public.portfolios drop constraint portfolios_origin_purchase_check;
alter table public.portfolios add constraint portfolios_origin_purchase_check check (
  (origin = 'discovery' and purchase_id is not null) or
  (origin = 'foyer' and purchase_id is null and series in ('portraits', 'pets') and size = 1 and delivery = 'preview' and free_unlocks = 0) or
  (origin = 'gift'  and purchase_id is null and series in ('portraits', 'pets', 'groups') and size = 1 and delivery = 'preview' and free_unlocks = 0) or
  coalesce((origin = 'beta' and purchase_id is null and user_id is not null
    and series in ('portraits', 'pets', 'groups') and size in (1, 4, 8, 16)
    and delivery = 'preview' and free_unlocks = 0), false) or
  coalesce((origin = 'reward' and purchase_id is null and user_id is not null
    and series in ('portraits', 'pets', 'groups') and size = 1
    and delivery = 'preview' and free_unlocks = 0), false)
);

-- Atomic reservation: verifies the achievement is recorded as earned, takes the one entitlement, and creates the portfolio and its single item.
-- Concurrent or repeated requests serialize on an advisory lock; the same request id replays to the same portfolio. Service role only.
create or replace function public.reserve_set_reward(
  p_id uuid, p_user uuid, p_set text, p_edition text, p_series text,
  p_effect text, p_source text, p_aspect text, p_subject text
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare cur public.set_reward_redemptions%rowtype; pf_status text;
begin
  if p_user is null or not exists(select 1 from auth.users where id = p_user) then raise exception 'reward_owner_required'; end if;
  if p_id is null or p_series is null or p_series not in ('portraits','pets','groups') or p_set is null or p_edition is null
    or p_effect is null or length(btrim(p_effect)) = 0 or p_source is null or length(btrim(p_source)) = 0 then
    raise exception 'reward_invalid_request';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('set_reward:' || p_user::text || ':' || p_set || ':' || p_edition, 0));
  if not exists(select 1 from public.set_awards where user_id = p_user and set_id = p_set and edition = p_edition) then
    raise exception 'reward_not_earned';
  end if;
  select * into cur from public.set_reward_redemptions where user_id = p_user and set_id = p_set and edition = p_edition for update;
  if found then
    if cur.status = 'redeemed' then raise exception 'reward_already_redeemed'; end if;
    if cur.portfolio_id = p_id then return p_id; end if;
    select status into pf_status from public.portfolios where id = cur.portfolio_id;
    if pf_status is not null and pf_status <> 'failed' then raise exception 'reward_already_reserved'; end if;
    delete from public.set_reward_redemptions where user_id = p_user and set_id = p_set and edition = p_edition;
  end if;
  insert into public.portfolios(id, purchase_id, user_id, series, size, status, free_unlocks, source_image, composition, delivery, pose, framing, aspect_ratio, subject, origin)
    values(p_id, null, p_user, p_series, 1, 'generating', 0, p_source,
      jsonb_build_object('reward', jsonb_build_object('set', p_set, 'edition', p_edition, 'effect', p_effect)),
      'preview', null, 'bust', p_aspect, p_subject, 'reward');
  insert into public.portfolio_items(portfolio_id, slot, preset, status) values(p_id, 0, p_effect, 'pending');
  insert into public.set_reward_redemptions(user_id, set_id, edition, status, portfolio_id) values(p_user, p_set, p_edition, 'reserved', p_id);
  return p_id;
end $$;
revoke all on function public.reserve_set_reward(uuid,uuid,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.reserve_set_reward(uuid,uuid,text,text,text,text,text,text,text) to service_role;

commit;
