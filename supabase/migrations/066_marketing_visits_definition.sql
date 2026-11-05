-- 066_marketing_visits_definition.sql
--
-- Makes the existing Marketing "Visits" figure mean the same thing as the new journey and activity reports.
--
-- NOT APPLIED. Optional and independent of 064/065 (the Journeys section does not need it).
--
-- THE PROBLEM. panel_marketing (migration 017) counted "visits" as the number of `session_start` events. The tracker
-- used to send session_start on EVERY page load, so a visitor who opened five pages counted as five visits, and the
-- figure disagreed with a session count by session_id (which is what 064 and 065 report).
--
-- THE DEFINITION, everywhere from now on:
--   SESSION / VISIT  = one distinct session_id (30 minutes idle ends it; a new browser tab starts one)
--   VISITOR          = one distinct anon_id
--   PAGE VIEW        = one page_view event
--
-- THE CHANGE. `visits` (in the headline, the sources table and the campaigns table) becomes
-- count(distinct session_id). Everything else in the function is exactly as 017 defined it.
--
-- WHAT THIS DOES NOT DO. It writes nothing and rewrites no history: no event is updated, deleted or invented. session_id
-- exists on every historical row, so the corrected count is exact for old and new rows alike, with no need to know
-- when the tracker changed. (Going forward the tracker sends session_start once per session, so it would agree anyway;
-- this makes the report right for data recorded before that change too.)
--
-- COMPATIBILITY. Same name, argument list and return type as 017, so `create or replace` keeps the function's owner and
-- existing grants. The grants are restated below exactly as 054 set them (service_role only), which is idempotent.
-- Other callers are unaffected: the app reads only the jsonb shape, which is unchanged (same keys).

-- PLANNING (why these are PL/pgSQL, not plain SQL functions). They take a time window as a parameter. A SQL-language function is always
-- planned WITHOUT its argument values, so the planner cannot see how small the window is and picks join strategies that scale
-- quadratically with the number of sessions (measured in an in-memory Postgres: 30k events 2.5 s, 60k 8.5 s, 120k 32 s, versus
-- 0.6 s at 30k for the same statement planned with the argument known). PL/pgSQL plans each call for its actual arguments, and
-- `set plan_cache_mode = force_custom_plan` keeps it that way. The result, the signature, the grants and the callers are
-- unchanged. `rows` gives the set-returning helper a realistic size estimate. All settings are local to these functions.

begin;

create or replace function public.panel_marketing(days int default 7)
returns jsonb language plpgsql stable set plan_cache_mode = force_custom_plan as $$
#variable_conflict use_column
begin
  return (
with
  span as (select (now() - make_interval(days => days)) as since),
  e as (select * from public.events where created_at >= (select since from span)),
  headline as (
    select count(distinct session_id)                           visits,         -- was: count of session_start events
           count(distinct anon_id)                              people,
           count(*) filter (where name = 'series_view')         series_views,
           count(*) filter (where name = 'printshop_open')      printshop,
           count(*) filter (where name = 'print_checkout_open') print_checkout
    from e
  ),
  sources as (
    select coalesce(nullif(utm->>'utm_source',''),'Direct') source,
           count(distinct session_id)                       visits,             -- was: session_start events
           count(*) filter (where name = 'purchase_complete') paid
    from e group by 1 order by 2 desc limit 10
  ),
  campaigns as (
    select coalesce(nullif(utm->>'utm_content',''),'—') content,
           coalesce(nullif(utm->>'utm_campaign',''),'—') campaign,
           count(distinct session_id)                       visits,             -- was: session_start events
           count(*) filter (where name = 'purchase_complete') paid
    from e where utm is not null group by 1,2 order by 3 desc limit 10
  ),
  rooms as (
    select coalesce(series,'—') room, count(*) n
    from e where name = 'series_view' group by 1 order by 2 desc limit 8
  ),
  pages as (
    select coalesce(props->>'target','—') target, count(*) n
    from e where name = 'nav_click' group by 1 order by 2 desc limit 8
  )
select jsonb_build_object(
  'days', days,
  'headline',  (select to_jsonb(headline) from headline),
  'sources',   coalesce((select jsonb_agg(to_jsonb(sources))   from sources),   '[]'::jsonb),
  'campaigns', coalesce((select jsonb_agg(to_jsonb(campaigns)) from campaigns), '[]'::jsonb),
  'rooms',     coalesce((select jsonb_agg(to_jsonb(rooms))     from rooms),     '[]'::jsonb),
  'pages',     coalesce((select jsonb_agg(to_jsonb(pages))     from pages),     '[]'::jsonb)
));
end
$$;

revoke all on function public.panel_marketing(int) from public, anon, authenticated;
grant execute on function public.panel_marketing(int) to service_role;

commit;
