-- Admin Phase 2, visitor journeys: READ-ONLY checks. Paste into the Supabase SQL Editor. Nothing here writes.
-- Part A works today (before migration 065). Part B needs 065 applied.

-- A1. Is anything beyond session_start / page_view recorded yet? (Expect only those two before this change is deployed.)
select name, count(*) events, count(distinct session_id) sessions, count(distinct anon_id) visitors, min(created_at) first_seen, max(created_at) last_seen
from public.events group by 1 order by 2 desc;

-- A2. session_start fires on EVERY page load. If this ratio is well above 1, the existing "Visits" card counts page loads.
select count(*) filter (where name = 'session_start') session_start_events,
       count(distinct session_id)                    distinct_sessions,
       round(count(*) filter (where name = 'session_start')::numeric / nullif(count(distinct session_id), 0), 2) events_per_session
from public.events where created_at >= now() - interval '7 days';

-- A3. How long are sessions, in page views? (A page_view-only picture of what journeys can show today.)
select pv_per_session, count(*) sessions from (
  select session_id, count(*) filter (where name = 'page_view') pv_per_session
  from public.events where created_at >= now() - interval '7 days' group by 1) s
group by 1 order by 1;

-- A4. After deploy: do events carry the new reserved keys? (Expect rows with eid and seq once visitors with consent browse.)
select count(*) total,
       count(*) filter (where props ? '_eid') with_event_id,
       count(*) filter (where props ? '_seq') with_sequence,
       count(*) filter (where props ? '_t')   with_browser_time
from public.events where created_at >= now() - interval '1 day';

-- A5. After deploy: duplicates that the reports will collapse (same _eid more than once).
select props->>'_eid' as eid, count(*) copies from public.events
where props ? '_eid' and created_at >= now() - interval '7 days' group by 1 having count(*) > 1 order by 2 desc limit 20;

-- A6. After deploy: the action events and that they carry only the whitelisted keys (expect: series, effects, n, status, plus _eid/_seq/_t).
select name, jsonb_object_keys(props) as key, count(*) n
from public.events where name in ('upload_start','upload_complete','suggestions_shown','craft_start','craft_complete','craft_fail','checkout_open','print_checkout_open')
  and created_at >= now() - interval '7 days'
group by 1, 2 order by 1, 2;

-- A7. After deploy: generation outcomes, kept apart. Request result vs generation vs quality (expect craft_quality rows with the two words only).
select props->>'series' series, props->>'generation' generation, props->>'quality' quality, count(*) n
from public.events where name = 'craft_quality' and created_at >= now() - interval '7 days' group by 1, 2, 3 order by 4 desc;

-- A8. After deploy: Gift Shop steps from visitor journeys, and the pages that now send page_view (expect homepage, gallery, community, gift wizard).
select name, count(*) events, count(distinct session_id) sessions from public.events
where name like 'gift\_%' and created_at >= now() - interval '7 days' group by 1 order by 2 desc;
select path, count(*) page_views, count(distinct anon_id) visitors from public.events
where name = 'page_view' and path in ('/', '/homepage.next.html', '/gallery.html', '/community.html', '/gift-wizard.next.html') and created_at >= now() - interval '7 days' group by 1 order by 2 desc;

-- A9. After deploy: session_start should now be ONE per session. (Before the tracker change the ratio in A2 is above 1; for NEW sessions it should be 1.00.)
select count(*) filter (where name = 'session_start') starts, count(distinct session_id) sessions
from public.events where created_at >= now() - interval '1 day';

-- B. AFTER migrations 064, 065, 066 (each function returns one jsonb document of aggregates):
-- select public.panel_journey(7, null, null, null, 5);
-- select public.panel_journey_table(7, null, null, null, '[]'::jsonb);
-- select public.panel_journey_table(7, 'mobile', null, null, '[{"pos":1,"label":"/portraits.html"}]'::jsonb);
--
-- B2. After 066: the three reports must agree on visits/sessions and visitors (expect equal numbers on each line).
-- select (public.panel_marketing(7))->'headline'->>'visits'        as marketing_visits,
--        (public.panel_activity(7))->'headline'->>'sessions'       as activity_sessions,
--        (public.panel_journey(7, null, null, null, 5))->'meta'->>'sessions' as journey_sessions;
-- select (public.panel_marketing(7))->'headline'->>'people'        as marketing_visitors,
--        (public.panel_activity(7))->'headline'->>'visitors'       as activity_visitors,
--        (public.panel_journey(7, null, null, null, 5))->'meta'->>'visitors' as journey_visitors;
--
-- B3. Timing on YOUR data (run before relying on long ranges; compare with the Supabase statement timeout for service_role):
-- explain (analyze, buffers) select public.panel_journey(30, null, null, null, 5);
-- explain (analyze, buffers) select public.panel_journey_table(30, null, null, null, '[]'::jsonb);
-- explain (analyze, buffers) select public.panel_marketing(30);
--
-- B4. Grants (expect anon=false, authenticated=false, service_role=true on every row):
-- select r, f, has_function_privilege(r, f, 'execute') ok
-- from (values ('anon'),('authenticated'),('service_role')) a(r),
--      (values ('public.journey_sessions(int)'), ('public.journey_step(text,text,jsonb)'), ('public.panel_journey(int,text,text,text,int)'),
--              ('public.panel_journey_table(int,text,text,text,jsonb)'), ('public.panel_activity(int)'), ('public.panel_ai_ops(int)'),
--              ('public.panel_marketing(int)')) b(f)
-- order by f, r;
