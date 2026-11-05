-- Admin Phase 2, increment 1: READ-ONLY checks against real data. Paste into the Supabase SQL Editor.
-- Nothing here writes. Run A first (works today, before migration 064); run B after 064 is applied.

-- A1. Which event names actually arrive, and how many people (last 7 days)?
select name, count(*) events, count(distinct anon_id) people, min(created_at)::date first_day, max(created_at) last_seen
from public.events where created_at >= now() - interval '7 days' group by 1 order by 2 desc;

-- A2. Which pages send page_view events? (Pages that load the tracker.) Expect only creation pages.
select coalesce(path,'-') path, count(*) page_views, count(distinct anon_id) visitors
from public.events where name = 'page_view' and created_at >= now() - interval '7 days' group by 1 order by 2 desc limit 25;

-- A3. Render telemetry: which Series write qa_log, and in what states?
select series, status, count(*) n, round(avg(duration_ms)) avg_ms, sum(cost_cents) est_cost_cents
from public.qa_log where created_at >= now() - interval '7 days' group by 1,2 order by 1,3 desc;

-- A4. Which craft_events names exist? (Only craft_started is written by the app today.)
select event, series, count(*) n from public.craft_events where created_at >= now() - interval '7 days' group by 1,2 order by 3 desc;

-- A5. Gift generation: statuses, kinds, and how many rows carry a recorded duration.
select kind, status, count(*) n, count(*) filter (where generation ? 'durationMs') with_duration, sum(attempts) attempts
from public.gift_generations where created_at >= now() - interval '7 days' group by 1,2 order by 3 desc;

-- A6. Gift previews.
select status, count(*) n, count(*) filter (where generation ? 'durationMs') with_duration, sum(attempts) attempts
from public.gift_previews where created_at >= now() - interval '7 days' group by 1 order by 2 desc;

-- A7. Pieces delivered per Series (the only success record for Pets and Groups).
select series, count(*) pieces from public.collection_pieces where created_at >= now() - interval '7 days' group by 1 order by 2 desc;

-- A8. Application incidents.
select coalesce(series, surface) area, count(*) incidents, sum(count) occurrences
from public.error_log where last_seen >= now() - interval '7 days' group by 1 order by 3 desc;

-- B. AFTER migration 064: the two functions the panel calls. Each returns one jsonb document of aggregates.
-- select public.panel_activity(7);
-- select public.panel_ai_ops(7);
-- Grants (expect anon=false, authenticated=false, service_role=true on every row):
-- select r, has_function_privilege(r, 'public.panel_activity(int)', 'execute') activity,
--           has_function_privilege(r, 'public.panel_ai_ops(int)', 'execute') ai_ops
-- from (values ('anon'),('authenticated'),('service_role')) v(r);
