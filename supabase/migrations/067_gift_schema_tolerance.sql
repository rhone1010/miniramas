-- 067: make the Admin Gift Shop reporting tolerant of an older Gift schema.
--
-- WHY. 064 (panel_ai_ops) and 065 (panel_journey_table) read public.gift_generations (migration 059) and
-- public.gift_previews.generation (migration 058). PL/pgSQL resolves table and column names only when the function RUNS, so
-- both installed cleanly, then panel_journey_table failed on a database without 058:
--     ERROR 42703: column p.generation does not exist
-- panel_ai_ops has the same exposure. This migration changes nothing else: both functions keep their signatures, return shape and
-- grants; only the Gift parts move into two helpers that look at what exists (to_regclass) and read the recorded verdict through
-- to_jsonb(row), so a missing column or table gives zeros instead of an error. Where 058/059 ARE applied the numbers are the same.
-- NOT APPLIED until you run it. Apply AFTER 064, 065 and 066. Safe on a database that already has 058/059, and safe to re-run.
-- Functions only: no table, column, policy or data is touched. Re-runnable. service_role only.
begin;

create or replace function public.journey_gift_stats(days int default 7)
returns jsonb language plpgsql stable as $fn$
declare
  since    timestamptz := now() - make_interval(days => greatest(days, 1));
  has_gen  boolean := to_regclass('public.gift_generations') is not null;
  has_prev boolean := to_regclass('public.gift_previews') is not null;
  ready    text;
  accepted text;
  res      jsonb;
  gq       jsonb := '{"passed":0,"below_bar":0,"unscored":0}'::jsonb;
  pq       jsonb := '{"passed":0,"below_bar":0,"unscored":0}'::jsonb;
begin
  ready := concat_ws(' or ',
    case when has_gen  then 'exists (select 1 from public.gift_generations g where g.session_id = gs.id and g.status = ''ready'')' end,
    case when has_prev then 'exists (select 1 from public.gift_previews p where p.session_id = gs.id and p.status = ''ready'')' end);
  if ready = '' then ready := 'false'; end if;
  accepted := case when has_gen then 'exists (select 1 from public.gift_generations g where g.session_id = gs.id and g.accepted_at is not null)' else 'false' end;

  -- Gift sessions: its own server-side records. Not tied to a browser session or to the journey filters.
  execute format($q$
    select to_jsonb(x) from (
      select count(*) as starts,
             (count(*) filter (where %1$s))::int as reached_previews,
             (count(*) filter (where %2$s))::int as accepted,
             (count(*) filter (where gs.order_id is not null))::int as ordered,
             (count(*) filter (where gs.status = 'active' and gs.order_id is null and gs.expires_at > now() and (%1$s)))::int as saved_waiting,
             (count(*) filter (where gs.last_activity_at > gs.created_at + interval '30 minutes'))::int as returned_later,
             (count(*) filter (where gs.order_id is null and gs.pinned_at is null and (gs.status = 'expired' or gs.expires_at <= now())))::int as abandoned
      from public.gift_sessions gs where gs.created_at >= $1) x$q$, ready, accepted) into res using since;

  -- The Gift pipeline's own recorded verdict (generation->>'quality': passed | below_bar | unscored) of READY results.
  if has_gen then
    execute $q$
      select jsonb_build_object('passed', count(*) filter (where q = 'passed'), 'below_bar', count(*) filter (where q = 'below_bar'),
                                'unscored', count(*) filter (where q not in ('passed', 'below_bar')))
      from (select coalesce(to_jsonb(g)->'generation'->>'quality', 'unscored') as q
            from public.gift_generations g where g.status = 'ready' and g.created_at >= $1) t$q$ into gq using since;
  end if;
  if has_prev then
    execute $q$
      select jsonb_build_object('passed', count(*) filter (where q = 'passed'), 'below_bar', count(*) filter (where q = 'below_bar'),
                                'unscored', count(*) filter (where q not in ('passed', 'below_bar')))
      from (select coalesce(to_jsonb(p)->'generation'->>'quality', 'unscored') as q
            from public.gift_previews p where p.status = 'ready' and p.created_at >= $1) t$q$ into pq using since;
  end if;

  return res || jsonb_build_object('resumed_recorded', null, 'quality', jsonb_build_object(
    'gen_passed', gq->'passed', 'gen_below_bar', gq->'below_bar', 'gen_unscored', gq->'unscored',
    'prev_passed', pq->'passed', 'prev_below_bar', pq->'below_bar', 'prev_unscored', pq->'unscored'));
end
$fn$;

create or replace function public.ai_ops_gift(days int default 7)
returns jsonb language plpgsql stable as $fn$
declare
  since    timestamptz := now() - make_interval(days => greatest(days, 1));
  zero_g   jsonb := '{"requests":0,"ready":0,"failed":0,"in_flight":0,"free_kind":0,"paid_kind":0,"correction_kind":0,"attempts":0,"timed":0,"p50_ms":null,"p95_ms":null}'::jsonb;
  zero_p   jsonb := '{"requests":0,"ready":0,"failed":0,"in_flight":0,"attempts":0,"timed":0,"p50_ms":null,"p95_ms":null}'::jsonb;
  gens     jsonb := zero_g;
  prevs    jsonb := zero_p;
  tpl      text := $q$
    with g as (select * from %1$s where created_at >= $1),
    t as (select case when to_jsonb(g)->'generation'->>'durationMs' ~ '^[0-9]+(\.[0-9]+)?$' then (to_jsonb(g)->'generation'->>'durationMs')::numeric end as ms
          from g where status = 'ready')
    select jsonb_build_object(
      'requests',  (select count(*) from g),
      'ready',     (select count(*) from g where status = 'ready'),
      'failed',    (select count(*) from g where status = 'failed'),
      'in_flight', (select count(*) from g where status in ('pending', 'generating'))%2$s,
      'attempts',  (select coalesce(sum(attempts), 0) from g),
      'timed',     (select count(ms) from t),
      'p50_ms',    (select round((percentile_cont(0.5)  within group (order by ms))::numeric) from t),
      'p95_ms',    (select round((percentile_cont(0.95) within group (order by ms))::numeric) from t))$q$;
begin
  if to_regclass('public.gift_generations') is not null then
    execute format(tpl, 'public.gift_generations', $q$,
      'free_kind',       (select count(*) from g where kind = 'free'),
      'paid_kind',       (select count(*) from g where kind = 'paid'),
      'correction_kind', (select count(*) from g where kind = 'correction')$q$) into gens using since;
  end if;
  if to_regclass('public.gift_previews') is not null then
    execute format(tpl, 'public.gift_previews', '') into prevs using since;
  end if;
  return jsonb_build_object('generations', gens, 'previews', prevs);
end
$fn$;

-- The two reports, unchanged except that their Gift parts now come from the helpers above.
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
  'gift', public.ai_ops_gift(days),
  'errors', coalesce((select jsonb_agg(to_jsonb(errs)) from errs), '[]'::jsonb)
));
end
$$;

create or replace function public.panel_journey_table(days int default 7, p_device text default null, p_series text default null, p_source text default null, p_where jsonb default '[]'::jsonb)
returns jsonb language plpgsql stable set plan_cache_mode = force_custom_plan as $$
#variable_conflict use_column
begin
  return (
with
js as materialized (
  select * from public.journey_sessions(days) s
  where (p_device is null or s.device = p_device) and (p_series is null or p_series = any(s.series))
    and (p_source is null or s.source = p_source) and not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(p_where) = 'array' then p_where else '[]'::jsonb end) w
    where s.steps[case when (w->>'pos') ~ '^[1-9]$' then (w->>'pos')::int else 0 end] is distinct from (w->>'label')
  )
),
totals as (
  select count(*) as sessions, count(distinct anon_id) as visitors,
         coalesce(sum(page_views), 0)::int as page_views, coalesce(sum(actions), 0)::int as actions,
         (count(*) filter (where cardinality(steps) = 1))::int as bounced,
         round(avg(cardinality(steps)), 1) as avg_steps,
         count(distinct anon_id) filter (where is_returning) as returning_visitors
  from js
),
entries as (
  select steps[1] as page, source, count(*) as sessions, count(distinct anon_id) as visitors,
         (count(*) filter (where cardinality(steps) = 1))::int as bounced
  from js group by 1, 2 order by 3 desc limit 15
),
journeys as (
  select steps[1:6] as steps, count(*) as sessions, count(distinct anon_id) as visitors
  from js group by steps[1:6] order by 2 desc limit 15
),
stages(ord, stage, labels) as (
  values (1, 'Landed', null::text[]),
         (2, 'Photo uploaded',       array['Photo uploaded']),
         (3, 'Curator',              array['Curator']),
         (4, 'Generation started',   array['Generation started']),
         (5, 'Request succeeded',    array['Request succeeded']),
         (6, 'Generation completed', array['Quality passed', 'Quality failed', 'Quality unavailable']),
         (7, 'Quality passed',       array['Quality passed']),
         (8, 'Checkout opened',      array['Checkout opened', 'Print checkout opened']),
         (9, 'Purchase',             array['Purchase'])
),
gift_stages(ord, stage, label) as (
  values (1, 'Gift started', 'Gift started'), (2, 'Gift resumed', 'Gift resumed'), (3, 'Gift effect chosen', 'Gift effect chosen'),
         (4, 'Gift previews requested', 'Gift previews requested'), (5, 'Gift product requested', 'Gift product requested'),
         (6, 'Gift result accepted', 'Gift result accepted'), (7, 'Gift added to cart', 'Gift added to cart'), (8, 'Gift checkout opened', 'Gift checkout opened')
),
gift_journey as (
  select gs.ord, gs.stage, (count(*) filter (where gs.label = any(j.steps)))::int as reached
  from gift_stages gs cross join js j group by gs.ord, gs.stage order by gs.ord
),
funnel as (
  select st.ord, st.stage,
         (count(*) filter (where st.labels is null or j.steps && st.labels))::int as reached
  from stages st cross join js j group by st.ord, st.stage order by st.ord
),
occ as (
  select label, count(*)::int as occurrences, count(distinct session_id)::int as sessions
  from js, unnest(js.steps) as label where label !~ '^/' group by label
),
eff as (
  select e as effect, count(*)::int as chosen, count(distinct session_id)::int as sessions
  from js, unnest(js.effects) as e group by e order by 2 desc limit 12
),
dev as (
  select device, count(*) as sessions, count(distinct anon_id) as visitors, round(avg(cardinality(steps)), 1) as avg_steps,
         (count(*) filter (where cardinality(steps) = 1))::int as bounced,
         (count(*) filter (where steps && array['Generation started']))::int as started,
         (count(*) filter (where steps && array['Checkout opened', 'Print checkout opened']))::int as checkout
  from js group by device order by 2 desc
),
ret as (
  select is_returning as returning, count(*) as sessions, count(distinct anon_id) as visitors,
         (count(*) filter (where steps && array['Generation started']))::int as started,
         (count(*) filter (where steps && array['Purchase']))::int as purchased
  from js group by is_returning
),
first_seen as (select name, min(created_at) as first_at, count(*) as events from public.events group by name)
select jsonb_build_object(
  'days', days,
  'totals',   (select to_jsonb(totals) from totals),
  'entries',  coalesce((select jsonb_agg(to_jsonb(entries)  order by sessions desc) from entries),  '[]'::jsonb),
  'journeys', coalesce((select jsonb_agg(to_jsonb(journeys) order by sessions desc) from journeys), '[]'::jsonb),
  'funnel',   coalesce((select jsonb_agg(to_jsonb(funnel)   order by ord)           from funnel),    '[]'::jsonb),
  'actions',  coalesce((select jsonb_agg(to_jsonb(occ))                              from occ),       '[]'::jsonb),
  'effects',  coalesce((select jsonb_agg(to_jsonb(eff)      order by chosen desc)   from eff),       '[]'::jsonb),
  'devices',  coalesce((select jsonb_agg(to_jsonb(dev)      order by sessions desc) from dev),       '[]'::jsonb),
  'returning',coalesce((select jsonb_agg(to_jsonb(ret))                              from ret),       '[]'::jsonb),
  'gift_journey', coalesce((select jsonb_agg(to_jsonb(gift_journey) order by ord) from gift_journey), '[]'::jsonb),
  'gift',     public.journey_gift_stats(days),
  'coverage', jsonb_build_object(
      'first_seen', coalesce((select jsonb_object_agg(name, jsonb_build_object('first', first_at, 'events', events)) from first_seen), '{}'::jsonb))
));
end
$$;

-- service_role only, as in 054.
revoke all on function public.journey_gift_stats(int)                                from public, anon, authenticated;
revoke all on function public.ai_ops_gift(int)                                       from public, anon, authenticated;
revoke all on function public.panel_ai_ops(int)                                      from public, anon, authenticated;
revoke all on function public.panel_journey_table(int, text, text, text, jsonb)      from public, anon, authenticated;
grant execute on function public.journey_gift_stats(int)                             to service_role;
grant execute on function public.ai_ops_gift(int)                                    to service_role;
grant execute on function public.panel_ai_ops(int)                                   to service_role;
grant execute on function public.panel_journey_table(int, text, text, text, jsonb)   to service_role;

commit;
