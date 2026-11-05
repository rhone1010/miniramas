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

-- B. AFTER migration 065:
-- select public.panel_journey(7, null, null, null, 5);
-- select public.panel_journey_table(7, null, null, null, '[]'::jsonb);
-- select public.panel_journey_table(7, 'mobile', null, null, '[{"pos":1,"label":"/portraits.html"}]'::jsonb);
-- Grants (expect anon=false, authenticated=false, service_role=true on every row):
-- select r, f, has_function_privilege(r, f, 'execute') ok
-- from (values ('anon'),('authenticated'),('service_role')) a(r),
--      (values ('public.journey_sessions(int,text,text,text)'),('public.panel_journey(int,text,text,text,int)'),('public.panel_journey_table(int,text,text,text,jsonb)')) b(f);
