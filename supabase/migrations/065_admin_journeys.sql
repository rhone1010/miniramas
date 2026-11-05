-- 065_admin_journeys.sql
--
-- Admin Phase 2, visitor journey intelligence: read-only reporting over public.events.
--
-- NOT APPLIED. Independent of 064 (activity / AI operations). Until it is installed the Journey
-- explorer in the Marketing tab shows "not installed yet" and nothing else changes.
--
-- WHAT THIS ADDS: FOUR FUNCTIONS and no table, column, index, trigger or data change.
--   journey_step(name, path)    one place that turns a recorded event into a journey step
--   journey_series(path)        the Series a page belongs to
--   journey_sessions(...)       INTERNAL helper: one row per session with its ordered steps. Carries
--                               anon_id / session_id, so it is service_role only and the panel never
--                               returns its rows; only the two aggregate functions below are exposed to the app.
--   panel_journey(...)          the path tree: nodes, links, exits, path prefixes (aggregates only)
--   panel_journey_table(...)    the behavioural tables for any (filtered, or node-selected) set of sessions
--
-- HOW A JOURNEY IS BUILT
--   Events are de-duplicated first: an event the browser sent twice (a retry) carries the same _eid
--   and counts once. Events with no _eid (everything recorded before the tracker sent one) are kept as is.
--   Inside a session events are ordered by the browser's own timestamp (_t) and sequence (_seq) when the
--   tracker sent them, else by arrival time, then by row id: so a batch inserted in one statement
--   (identical created_at) still orders correctly.
--   Only events that are journey steps count (journey_step below). Consecutive repeats of one step merge
--   (a reload is not a new step) and the number of page views merged is kept.
--   A SESSION is the tracker's session_id (30 minutes idle, one browser tab). A VISITOR is anon_id, counted
--   once. A PAGE VIEW is one page_view event. The three are always reported separately.
--
-- WHAT IS NOT HERE: no new tracking, no content. Only paths, step labels, series, device class, first-touch
-- source, and effect ids. No photograph, prompt, email, owner key, IP or user agent is read or returned.
--
-- HONESTY ABOUT COVERAGE: the functions report only what was recorded, and say since when each event name has
-- been recorded (coverage.first_seen). Nothing is inferred or back-filled for earlier periods.
--
-- Permissions follow 054: service_role only.

begin;

create or replace function public.journey_step(name text, path text)
returns text language sql immutable as $$
  select case name
    when 'page_view'           then nullif(regexp_replace(coalesce(path, ''), '[?#].*$', ''), '')
    when 'upload_complete'     then 'Photo uploaded'
    when 'suggestions_shown'   then 'Curator'
    when 'craft_start'         then 'Generation started'
    when 'craft_complete'      then 'Generation finished'
    when 'craft_fail'          then 'Generation failed'
    when 'checkout_open'       then 'Checkout opened'
    when 'print_checkout_open' then 'Print checkout opened'
    when 'purchase_complete'   then 'Purchase'
    else null
  end
$$;

create or replace function public.journey_series(path text)
returns text language sql immutable as $$
  select case
    when path ~* '^/groups'                                          then 'groups'
    when path ~* '^/(pets|wallpapers-pets|wallpapers-halloween-pets)' then 'pets'
    when path ~* '^/(portraits|wallpapers-portraits)'                then 'portraits'
    else null
  end
$$;

-- INTERNAL: one row per session. Not callable by the app roles; the two panel_* functions aggregate it.
create or replace function public.journey_sessions(days int default 7, p_device text default null, p_series text default null, p_source text default null)
returns table (
  session_id uuid, anon_id uuid, device text, source text, series text[],
  steps text[], step_views int[], page_views int, actions int, effects text[],
  first_at timestamptz, is_returning boolean
)
language sql stable as $$
with
span as (select now() - make_interval(days => greatest(days, 1)) as since),
raw as (
  select distinct on (coalesce(e.props->>'_eid', e.id::text))
         e.id, e.session_id, e.anon_id, e.name, e.path, nullif(e.device, '') as device, e.series, e.utm, e.props, e.created_at,
         coalesce(case when e.props->>'_t'   ~ '^[0-9]{12,14}$' then (e.props->>'_t')::numeric end, extract(epoch from e.created_at) * 1000) as t_ms,
         coalesce(case when e.props->>'_seq' ~ '^[0-9]{1,9}$'   then (e.props->>'_seq')::numeric end, 0) as seq
  from public.events e
  where e.created_at >= (select since from span)
  order by coalesce(e.props->>'_eid', e.id::text), e.id
),
stepped as (
  select r.*, public.journey_step(r.name, r.path) as step from raw r
),
marked as (
  select session_id, step, name, t_ms, seq, id,
         case when lag(step) over w is distinct from step then 1 else 0 end as is_new
  from stepped where step is not null
  window w as (partition by session_id order by t_ms, seq, id)
),
numbered as (
  select *, sum(is_new) over (partition by session_id order by t_ms, seq, id) as run from marked
),
runs as (
  select session_id, run, min(step) as step, (count(*) filter (where name = 'page_view'))::int as views
  from numbered group by session_id, run
),
seqs as (
  select session_id, array_agg(step order by run) as steps, array_agg(views order by run) as step_views
  from runs group by session_id
),
sess as (
  select r.session_id,
         (array_agg(r.anon_id order by r.t_ms, r.seq, r.id))[1]                                  as anon_id,
         (array_agg(r.device  order by r.t_ms, r.seq, r.id) filter (where r.device is not null))[1] as device,
         (array_agg(r.utm     order by r.t_ms, r.seq, r.id) filter (where r.utm is not null))[1]    as utm,
         array_remove(array_agg(distinct coalesce(nullif(r.series, ''), public.journey_series(r.path))), null) as series,
         min(r.created_at) as first_at,
         (count(*) filter (where r.name = 'page_view'))::int                                     as page_views,
         (count(*) filter (where r.name not in ('page_view', 'session_start')))::int             as actions
  from raw r group by r.session_id
),
eff as (
  select r.session_id, array_agg(x.effect) as effects
  from raw r,
       lateral jsonb_array_elements_text(case when jsonb_typeof(r.props->'effects') = 'array' then r.props->'effects' else '[]'::jsonb end) as x(effect)
  where r.name = 'craft_start'
  group by r.session_id
),
fin as (
  select s.session_id, s.anon_id, coalesce(s.device, 'unknown') as device,
         case
           when nullif(s.utm->>'utm_source', '') is not null then lower(s.utm->>'utm_source')
           when nullif(s.utm->>'referrer', '')   is not null then lower(regexp_replace(regexp_replace(s.utm->>'referrer', '^https?://([^/:?#]+).*$', '\1'), '^www\.', ''))
           else 'direct'
         end as source,
         s.series, q.steps, q.step_views, s.page_views, s.actions, coalesce(e.effects, '{}'::text[]) as effects, s.first_at,
         exists (select 1 from public.events p where p.anon_id = s.anon_id and p.created_at < (select since from span)) as is_returning
  from sess s join seqs q using (session_id) left join eff e using (session_id)
)
select f.session_id, f.anon_id, f.device, f.source, f.series, f.steps, f.step_views, f.page_views, f.actions, f.effects, f.first_at, f.is_returning
from fin f
where (p_device is null or f.device = p_device)
  and (p_series is null or p_series = any(f.series))
  and (p_source is null or f.source = p_source)
$$;

-- ── THE PATH TREE ───────────────────────────────────────────
create or replace function public.panel_journey(days int default 7, p_device text default null, p_series text default null, p_source text default null, p_depth int default 5)
returns jsonb language sql stable as $$
with
d as (select least(greatest(coalesce(p_depth, 5), 1), 5) as depth),
js as (select * from public.journey_sessions(days, p_device, p_series, p_source)),
pos_steps as (
  select js.session_id, js.anon_id, g.pos, js.steps[g.pos] as label, js.step_views[g.pos] as views, cardinality(js.steps) as n
  from js, lateral generate_series(1, least(cardinality(js.steps), (select depth from d))) as g(pos)
),
nodes as (
  select pos, label, count(*) as sessions, count(distinct anon_id) as visitors, coalesce(sum(views), 0)::int as page_views
  from pos_steps group by pos, label
),
links as (
  select a.pos as from_pos, a.label as from_label, b.label as to_label, count(*) as sessions
  from pos_steps a join pos_steps b on b.session_id = a.session_id and b.pos = a.pos + 1
  group by a.pos, a.label, b.label order by 4 desc limit 300
),
exits as (select pos, label, count(*) as sessions from pos_steps where pos = n group by pos, label),
continues as (
  select pos, label, count(*) as sessions from pos_steps
  where pos = (select depth from d) and n > pos group by pos, label
),
paths as (
  select js.steps[1:g.k] as steps, count(*) as sessions, count(distinct js.anon_id) as visitors,
         (count(*) filter (where cardinality(js.steps) = g.k))::int as ended
  from js, lateral generate_series(1, least(cardinality(js.steps), (select depth from d))) as g(k)
  group by js.steps[1:g.k] order by 2 desc limit 600
),
srcs as (
  select source, count(*) as sessions
  from public.journey_sessions(days, p_device, p_series, null) group by source order by 2 desc limit 12
),
first_seen as (select name, min(created_at) as first_at from public.events group by name),
totals as (
  select count(*) as sessions, count(distinct anon_id) as visitors,
         coalesce(sum(page_views), 0)::int as page_views, coalesce(sum(actions), 0)::int as actions,
         count(distinct anon_id) filter (where is_returning) as returning_visitors,
         (count(*) filter (where cardinality(steps) = 1))::int as single_step
  from js
)
select jsonb_build_object(
  'days', days, 'depth', (select depth from d),
  'meta', (select to_jsonb(totals) from totals),
  'nodes',     coalesce((select jsonb_agg(to_jsonb(nodes)     order by pos, sessions desc) from nodes),     '[]'::jsonb),
  'links',     coalesce((select jsonb_agg(to_jsonb(links)     order by sessions desc)      from links),     '[]'::jsonb),
  'exits',     coalesce((select jsonb_agg(to_jsonb(exits))                                 from exits),     '[]'::jsonb),
  'continues', coalesce((select jsonb_agg(to_jsonb(continues))                             from continues), '[]'::jsonb),
  'paths',     coalesce((select jsonb_agg(to_jsonb(paths)     order by sessions desc)      from paths),     '[]'::jsonb),
  'sources',   coalesce((select jsonb_agg(to_jsonb(srcs))                                  from srcs),      '[]'::jsonb),
  'coverage', jsonb_build_object(
      'tracking_since', (select min(first_at) from first_seen),
      'first_seen', coalesce((select jsonb_object_agg(name, first_at) from first_seen), '{}'::jsonb))
)
$$;

-- ── THE BEHAVIOURAL TABLES ──────────────────────────────────
-- p_where narrows to a journey: [{"pos":1,"label":"/portraits.html"},{"pos":2,"label":"Photo uploaded"}] means
-- "sessions whose step 1 is that page AND whose step 2 is that action". An empty list means every session.
create or replace function public.panel_journey_table(days int default 7, p_device text default null, p_series text default null, p_source text default null, p_where jsonb default '[]'::jsonb)
returns jsonb language sql stable as $$
with
js as (
  select * from public.journey_sessions(days, p_device, p_series, p_source) s
  where not exists (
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
         (2, 'Photo uploaded',      array['Photo uploaded']),
         (3, 'Curator',             array['Curator']),
         (4, 'Generation started',  array['Generation started']),
         (5, 'Generation finished', array['Generation finished']),
         (6, 'Checkout opened',     array['Checkout opened', 'Print checkout opened']),
         (7, 'Purchase',            array['Purchase'])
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
span as (select now() - make_interval(days => greatest(days, 1)) as since),
-- Gift Shop: its own server-side records. Not tied to a browser session or to the filters above.
gift as (
  select count(*) as starts,
         (count(*) filter (where exists (select 1 from public.gift_generations g where g.session_id = gs.id and g.status = 'ready')
                              or exists (select 1 from public.gift_previews   p where p.session_id = gs.id and p.status = 'ready')))::int as reached_previews,
         (count(*) filter (where exists (select 1 from public.gift_generations g where g.session_id = gs.id and g.accepted_at is not null)))::int as accepted,
         (count(*) filter (where gs.order_id is not null))::int as ordered,
         (count(*) filter (where gs.status = 'active' and gs.order_id is null and gs.expires_at > now()
                              and (exists (select 1 from public.gift_generations g where g.session_id = gs.id and g.status = 'ready')
                                or exists (select 1 from public.gift_previews   p where p.session_id = gs.id and p.status = 'ready'))))::int as saved_waiting,
         (count(*) filter (where gs.last_activity_at > gs.created_at + interval '30 minutes'))::int as returned_later,
         (count(*) filter (where gs.order_id is null and gs.pinned_at is null and (gs.status = 'expired' or gs.expires_at <= now())))::int as abandoned
  from public.gift_sessions gs where gs.created_at >= (select since from span)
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
  'gift',     (select to_jsonb(gift) from gift) || jsonb_build_object('resumed_recorded', null),
  'coverage', jsonb_build_object(
      'first_seen', coalesce((select jsonb_object_agg(name, jsonb_build_object('first', first_at, 'events', events)) from first_seen), '{}'::jsonb))
)
$$;

-- service_role only, as in 054.
revoke all on function public.journey_step(text, text)                                from public, anon, authenticated;
revoke all on function public.journey_series(text)                                    from public, anon, authenticated;
revoke all on function public.journey_sessions(int, text, text, text)                 from public, anon, authenticated;
revoke all on function public.panel_journey(int, text, text, text, int)               from public, anon, authenticated;
revoke all on function public.panel_journey_table(int, text, text, text, jsonb)       from public, anon, authenticated;
grant execute on function public.journey_step(text, text)                             to service_role;
grant execute on function public.journey_series(text)                                 to service_role;
grant execute on function public.journey_sessions(int, text, text, text)              to service_role;
grant execute on function public.panel_journey(int, text, text, text, int)            to service_role;
grant execute on function public.panel_journey_table(int, text, text, text, jsonb)    to service_role;

commit;
