-- 073-preflight-readonly.sql
-- READ-ONLY. Run in the Supabase SQL Editor and send back the whole result. Changes nothing and returns no customer data.
with f as (
  select p.oid, p.prosrc, p.prosecdef, p.proconfig, md5(regexp_replace(prosrc,'s+','','g')) as body
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'gift_create_collection_session'
), cols(t, c) as (values
  ('portfolios','origin'), ('preview_ledger','unlocked_at'), ('preview_ledger','storage_path'),
  ('gift_sessions','collection_preview_id'), ('gift_sessions','unlock_portfolio_id'), ('gift_sessions','master_aspect'), ('gift_sessions','artwork_preview_id'),
  ('gift_batches','pack_id'), ('gift_batches','effect_ids'), ('gift_previews','master_path')
)
select '01 exactly one definition' as check_name, (select count(*) from f)::text as result, '1' as expected
union all select '02 current body', coalesce((select case body when '9be71cfdaa3b56a97c9d079fbea1cba3' then '057 original' when '2d47b6677861fa02c3b9926257983018' then '073 already applied' else 'DIFFERENT ' || body end from f limit 1), 'missing'), '057 original'
union all select '03 security definer', coalesce((select prosecdef::text from f limit 1), 'missing'), 'true'
union all select '04 search_path', coalesce((select array_to_string(proconfig, ',') from f limit 1), 'none'), 'search_path=public'
union all select '05 anon can execute', coalesce((select has_function_privilege('anon', oid, 'execute')::text from f limit 1), 'missing'), 'false'
union all select '06 authenticated can execute', coalesce((select has_function_privilege('authenticated', oid, 'execute')::text from f limit 1), 'missing'), 'false'
union all select '07 service_role can execute', coalesce((select has_function_privilege('service_role', oid, 'execute')::text from f limit 1), 'missing'), 'true'
union all select '08 missing columns', coalesce((select string_agg(t || '.' || c, ', ') from cols where not exists (select 1 from information_schema.columns i where i.table_schema = 'public' and i.table_name = cols.t and i.column_name = cols.c)), 'none'), 'none'
union all select '09 beta origin allowed (069)', coalesce((select (pg_get_constraintdef(oid) like '%beta%')::text from pg_constraint where conname = 'portfolios_origin_purchase_check' limit 1), 'missing'), 'true'
union all select '10 collection batches allowed (057)', (select exists (select 1 from pg_constraint where conrelid = to_regclass('public.gift_batches') and contype = 'c' and pg_get_constraintdef(oid) like '%collection%'))::text, 'true'
union all select '11 one active session per piece (057)', (to_regclass('public.gift_sessions_collection_unique') is not null)::text, 'true'
order by 1;
