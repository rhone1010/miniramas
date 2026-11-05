-- 064_admin_operations.sql
--
-- Admin Phase 2, increment 1: read-only reporting functions for Live Activity and AI Operations.
--
-- NOT APPLIED. Nothing in the app requires it: until it is installed the two panel sections show
-- "not installed yet" and every other tab is unchanged (lib/admin/panel-data.ts).
--
-- What this adds: TWO FUNCTIONS. No table, no column, no index, no trigger, no data change, no new
-- tracking. They read tables that already exist and are already written by the app:
--   public.events            (015)  visitors, sessions, page views, registrations
--   public.qa_log            (render telemetry written by the Portraits generator)
--   public.craft_events      (007)  one 'craft_started' row per effect requested, all Series
--   public.collection_pieces        pieces delivered (Pets and Groups leave no qa_log row)
--   public.gift_generations / gift_previews   Gift Shop generation outcomes and timing
--   public.error_log                application incidents
--
-- Same shape as the seven panel_* functions in 017: language sql, stable, one jsonb result,
-- the arithmetic in one place. They return AGGREGATES ONLY: counts, medians, totals. No email,
-- owner key, IP, user id, anon id or any other identifier ever leaves the database through them.
--
-- RECORDED vs ESTIMATED. Everything returned is a count or a timing the app recorded, EXCEPT
-- qa.est_cost_cents, which is the sum of qa_log.cost_cents: that column is written from fixed
-- per-call rates inside the generator (portraits/generate/route.ts QA_COST), not from a provider
-- invoice, so the panel labels it an estimate. Attempt counts are returned so the panel can price
-- Gift attempts with the same published rates, also labelled an estimate.
--
-- Permissions follow 054: not callable by anon or authenticated; service_role only (the Admin
-- server reads through supabaseAdmin).

-- PLANNING (why these are PL/pgSQL, not plain SQL functions). They take a time window as a parameter. A SQL-language function is always
-- planned WITHOUT its argument values, so the planner cannot see how small the window is and picks join strategies that scale
-- quadratically with the number of sessions (measured in an in-memory Postgres: 30k events 2.5 s, 60k 8.5 s, 120k 32 s, versus
-- 0.6 s at 30k for the same statement planned with the argument known). PL/pgSQL plans each call for its actual arguments, and
-- `set plan_cache_mode = force_custom_plan` keeps it that way. The result, the signature, the grants and the callers are
-- unchanged. `rows` gives the set-returning helper a realistic size estimate. All settings are local to these functions.

begin;

-- ── LIVE ACTIVITY ───────────────────────────────────────────
create or replace function public.panel_activity(days int default 7)
returns jsonb language plpgsql stable set plan_cache_mode = force_custom_plan as $$
#variable_conflict use_column
begin
  return (
with
  span as (select now() - make_interval(days => greatest(days, 1)) as since),
  e as (select * from public.events where created_at >= (select since from span)),
  headline as (
    select
      count(distinct anon_id)                                              visitors,
      count(distinct session_id)                                           sessions,
      count(*) filter (where name = 'page_view')                           page_views,
      count(distinct anon_id) filter (where name = 'signup')               registrants,
      count(distinct user_id) filter (where user_id is not null)           signed_in_users,
      count(distinct anon_id) filter (where created_at >= now() - interval '30 minutes') active_now,
      count(distinct anon_id) filter (where created_at >= now() - interval '24 hours')   last_24h,
      count(distinct anon_id) filter (where name = 'checkout_open' or name = 'print_checkout_open') reached_checkout,
      count(distinct anon_id) filter (where name = 'purchase_complete')    purchasers
    from e
  ),
  -- A returning visitor is someone in this window who was ALSO seen before it. (anon_id, created_at) is indexed.
  returning_v as (
    select count(distinct e.anon_id) n
    from e
    where exists (
      select 1 from public.events p
      where p.anon_id = e.anon_id and p.created_at < (select since from span)
    )
  ),
  daily as (
    select (created_at at time zone 'America/Los_Angeles')::date as day,
           count(distinct anon_id)                       visitors,
           count(distinct session_id)                    sessions,
           count(*) filter (where name = 'page_view')    page_views,
           count(distinct anon_id) filter (where name = 'signup') registrants
    from e group by 1 order by 1 desc limit 90
  ),
  devices as (
    select coalesce(nullif(device, ''), 'unknown') device,
           count(distinct anon_id) visitors, count(distinct session_id) sessions
    from e group by 1 order by 2 desc limit 6
  ),
  pages as (
    select coalesce(nullif(path, ''), '—') path,
           count(*) page_views, count(distinct anon_id) visitors
    from e where name = 'page_view' group by 1 order by 2 desc limit 12
  ),
  countries as (
    select coalesce(nullif(country, ''), '—') country, count(distinct anon_id) visitors
    from e group by 1 order by 2 desc limit 8
  ),
  coverage as (
    select count(distinct path) filter (where name = 'page_view') pages_tracked
    from e
  )
select jsonb_build_object(
  'days', days,
  'headline',  (select to_jsonb(headline) from headline) || jsonb_build_object('returning_visitors', (select n from returning_v)),
  'daily',     coalesce((select jsonb_agg(to_jsonb(daily) order by daily.day) from daily), '[]'::jsonb),
  'devices',   coalesce((select jsonb_agg(to_jsonb(devices))   from devices),   '[]'::jsonb),
  'pages',     coalesce((select jsonb_agg(to_jsonb(pages))     from pages),     '[]'::jsonb),
  'countries', coalesce((select jsonb_agg(to_jsonb(countries)) from countries), '[]'::jsonb),
  'pages_tracked', (select pages_tracked from coverage)
));
end
$$;

-- ── AI OPERATIONS ───────────────────────────────────────────
create or replace function public.panel_ai_ops(days int default 7)
returns jsonb language plpgsql stable set plan_cache_mode = force_custom_plan as $$
#variable_conflict use_column
begin
  return (
with
  span as (select now() - make_interval(days => greatest(days, 1)) as since),

  -- Portraits render telemetry (qa_log). Cost here is the generator's per-call ESTIMATE.
  qa as (select * from public.qa_log where created_at >= (select since from span)),
  qa_series as (
    select series,
           count(*)                                                        requests,
           count(*) filter (where status = 'passed')                       passed,
           count(*) filter (where status = 'failed')                       failed,
           count(*) filter (where status = 'errored')                      errored,
           count(*) filter (where status = 'intake_rejected')              rejected,
           count(*) filter (where status = 'redirected')                   redirected,
           count(*) filter (where status = 'in_progress' and created_at < now() - interval '15 minutes') stuck,
           count(*) filter (where first_pass)                              first_pass,
           coalesce(sum(attempts), 0)                                      attempts,
           round((percentile_cont(0.5)  within group (order by duration_ms) filter (where duration_ms is not null))::numeric) p50_ms,
           round((percentile_cont(0.95) within group (order by duration_ms) filter (where duration_ms is not null))::numeric) p95_ms,
           coalesce(sum(cost_cents), 0)                                    est_cost_cents
    from qa group by series order by 2 desc
  ),

  -- Every effect requested, every Series: one craft_started row per effect at the credit gate.
  crafts as (
    select series, count(*) requested, count(distinct owner_key) people,
           coalesce(-sum(credits_delta) filter (where credits_delta < 0), 0) credits_spent
    from public.craft_events
    where event = 'craft_started' and created_at >= (select since from span)
    group by series order by 2 desc
  ),

  -- Pieces delivered. Pets and Groups write no qa_log row, so this is their only success record.
  delivered as (
    select series, count(*) pieces
    from public.collection_pieces
    where created_at >= (select since from span)
    group by series order by 2 desc
  ),

  -- Gift Shop generation (gift_generations) and preview packs (gift_previews).
  gg as (select * from public.gift_generations where created_at >= (select since from span)),
  gg_timed as (
    select case when generation->>'durationMs' ~ '^[0-9]+(\.[0-9]+)?$' then (generation->>'durationMs')::numeric end ms
    from gg where status = 'ready'
  ),
  gift_gen as (
    select count(*)                                       requests,
           count(*) filter (where status = 'ready')       ready,
           count(*) filter (where status = 'failed')      failed,
           count(*) filter (where status in ('pending','generating')) in_flight,
           count(*) filter (where kind = 'free')          free_kind,
           count(*) filter (where kind = 'paid')          paid_kind,
           count(*) filter (where kind = 'correction')    correction_kind,
           coalesce(sum(attempts), 0)                     attempts
    from gg
  ),
  gp as (select * from public.gift_previews where created_at >= (select since from span)),
  gp_timed as (
    select case when generation->>'durationMs' ~ '^[0-9]+(\.[0-9]+)?$' then (generation->>'durationMs')::numeric end ms
    from gp where status = 'ready'
  ),
  gift_prev as (
    select count(*)                                       requests,
           count(*) filter (where status = 'ready')       ready,
           count(*) filter (where status = 'failed')      failed,
           count(*) filter (where status in ('pending','generating')) in_flight,
           coalesce(sum(attempts), 0)                     attempts
    from gp
  ),

  -- Application incidents seen in the window (error_log is deduplicated by fingerprint; count = occurrences).
  errs as (
    select coalesce(series, surface) area, count(*) incidents, coalesce(sum(count), 0) occurrences
    from public.error_log where last_seen >= (select since from span)
    group by 1 order by 3 desc limit 10
  )

select jsonb_build_object(
  'days', days,
  'portraits_qa', coalesce((select jsonb_agg(to_jsonb(qa_series)) from qa_series), '[]'::jsonb),
  'crafts',       coalesce((select jsonb_agg(to_jsonb(crafts))    from crafts),    '[]'::jsonb),
  'delivered',    coalesce((select jsonb_agg(to_jsonb(delivered)) from delivered), '[]'::jsonb),
  'gift', jsonb_build_object(
    'generations', (select to_jsonb(gift_gen) from gift_gen)
                   || jsonb_build_object(
                        'timed',  (select count(ms) from gg_timed),
                        'p50_ms', (select round((percentile_cont(0.5)  within group (order by ms))::numeric) from gg_timed),
                        'p95_ms', (select round((percentile_cont(0.95) within group (order by ms))::numeric) from gg_timed)),
    'previews',    (select to_jsonb(gift_prev) from gift_prev)
                   || jsonb_build_object(
                        'timed',  (select count(ms) from gp_timed),
                        'p50_ms', (select round((percentile_cont(0.5)  within group (order by ms))::numeric) from gp_timed),
                        'p95_ms', (select round((percentile_cont(0.95) within group (order by ms))::numeric) from gp_timed))
  ),
  'errors', coalesce((select jsonb_agg(to_jsonb(errs)) from errs), '[]'::jsonb)
));
end
$$;

-- service_role only, as in 054.
revoke all on function public.panel_activity(int) from public, anon, authenticated;
revoke all on function public.panel_ai_ops(int)   from public, anon, authenticated;
grant execute on function public.panel_activity(int) to service_role;
grant execute on function public.panel_ai_ops(int)   to service_role;

commit;
