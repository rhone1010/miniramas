-- 069: Permit explicitly identified, payment-free studio preview portfolios.
-- PREPARED ONLY. Do not apply without separate approval.
-- Requires portfolios_origin_purchase_check from 048; independent of 068.
-- This schema exception does not activate beta or initiate generation.
-- The application must authorize beta creation and dispatch server-side.
-- No purchase, entitlement, credit, existing row or policy is changed.
begin;
set local lock_timeout = '5s';

-- No IF EXISTS: a missing prerequisite must fail and roll back this transaction.
alter table public.portfolios drop constraint portfolios_origin_purchase_check;
alter table public.portfolios add constraint portfolios_origin_purchase_check check (
  (origin = 'discovery' and purchase_id is not null) or
  (origin = 'foyer' and purchase_id is null and series in ('portraits', 'pets') and size = 1 and delivery = 'preview' and free_unlocks = 0) or
  (origin = 'gift'  and purchase_id is null and series in ('portraits', 'pets', 'groups') and size = 1 and delivery = 'preview' and free_unlocks = 0) or
  coalesce((origin = 'beta' and purchase_id is null and user_id is not null
    and series in ('portraits', 'pets', 'groups') and size in (1, 4, 8, 16)
    and delivery = 'preview' and free_unlocks = 0), false)
);

-- Atomic creation and request replay using the existing portfolio primary key.
-- Only the server service role can call this. FREE_BETA_MODE is enforced by
-- the authenticated application route and again by dispatch/the shared worker.
create or replace function public.beta_create_studio_portfolio(
  p_id uuid, p_user uuid, p_series text, p_effects text[], p_source text,
  p_pose text, p_aspect text, p_subject text, p_skip_redirect boolean
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare existing public.portfolios%rowtype; inserted integer; n integer := cardinality(p_effects);
begin
  if p_user is null or not exists(select 1 from auth.users where id = p_user) then
    raise exception 'beta_owner_required';
  end if;
  if p_id is null or p_series is null or p_series not in ('portraits','pets','groups')
    or n is null or n not in (1,4,8,16) or p_source is null or length(btrim(p_source)) = 0
    or exists(select 1 from unnest(p_effects) e where e is null or length(btrim(e)) = 0)
    or (select count(distinct e) from unnest(p_effects) e) <> n then
    raise exception 'beta_invalid_selection';
  end if;
  insert into public.portfolios(id,purchase_id,user_id,series,size,status,free_unlocks,
    source_image,composition,delivery,pose,framing,aspect_ratio,subject,origin)
  values(p_id,null,p_user,p_series,n,'generating',0,p_source,
    jsonb_build_object('skip_redirect',coalesce(p_skip_redirect,false),'beta_effect_ids',to_jsonb(p_effects)),
    'preview',p_pose,'bust',p_aspect,p_subject,'beta')
  on conflict (id) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then
    select * into existing from public.portfolios where id = p_id for update;
    if existing.origin is distinct from 'beta' or existing.user_id is distinct from p_user
      or existing.series is distinct from p_series or existing.source_image is distinct from p_source
      or existing.composition->'beta_effect_ids' is distinct from to_jsonb(p_effects)
      or existing.composition->'skip_redirect' is distinct from to_jsonb(coalesce(p_skip_redirect,false))
      or existing.pose is distinct from p_pose or existing.aspect_ratio is distinct from p_aspect
      or existing.subject is distinct from p_subject then
      raise exception 'beta_request_conflict';
    end if;
    return p_id;
  end if;
  insert into public.portfolio_items(portfolio_id,slot,preset,status)
    select p_id, (ordinality - 1)::integer, effect, 'pending'
    from unnest(p_effects) with ordinality as effects(effect,ordinality);
  return p_id;
end $$;
revoke all on function public.beta_create_studio_portfolio(uuid,uuid,text,text[],text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.beta_create_studio_portfolio(uuid,uuid,text,text[],text,text,text,text,boolean) to service_role;

commit;
