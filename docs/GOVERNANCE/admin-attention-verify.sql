-- Admin "Needs attention" (migration 068): READ-ONLY checks. Paste into the Supabase SQL Editor. Nothing here writes.
-- Apply supabase/migrations/068_admin_attention.sql first (functions only; safe to re-run).

-- 1. Which sources can this database read? Expect every value "ok". An "unavailable" names a table or column that does not exist yet:
--    the Admin then lists that source as NOT CHECKED (never as clear).
select public.panel_attention() -> 'blocks' as blocks;

-- 2. How many evidence rows of each kind exist right now (candidates: the Admin applies the severity rules and grace periods).
select jsonb_array_length(public.panel_attention() -> 'orders')    as order_candidates,
       jsonb_array_length(public.panel_attention() -> 'purchases') as paid_not_delivered,
       jsonb_array_length(public.panel_attention() -> 'gift')      as gift_generation_problems,
       jsonb_array_length(public.panel_attention() -> 'assets')    as print_artwork_problems;

-- 3. The evidence itself, newest first. No payment or provider identifier is returned: only booleans (has_payment_ref, has_provider_ref, has_charge).
select jsonb_pretty(public.panel_attention() -> 'purchases') as paid_but_not_delivered;
select jsonb_pretty(public.panel_attention() -> 'orders')    as order_candidates;

-- 4. Cross-check a purchase the Admin calls "credits paid for but not granted" against the ledger directly (replace the session id):
-- select * from public.credit_ledger where reason = 'purchase' and ref_id = '<stripe_session_id>';
-- ...and one it calls "no entitlement":
-- select * from public.entitlements where purchase_id = '<purchase id>';

-- 5. Grants (expect anon=false, authenticated=false, service_role=true):
select r, has_function_privilege(r, 'public.panel_attention()', 'execute') as ok
from (values ('anon'), ('authenticated'), ('service_role')) a(r);

-- 6. Timing on YOUR data (it reads several tables; it should be milliseconds at current volume):
-- explain (analyze, buffers) select public.panel_attention();

-- Rollback (nothing else depends on it; Admin then shows the limited view and says so):
-- drop function if exists public.panel_attention();
