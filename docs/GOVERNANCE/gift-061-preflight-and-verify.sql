-- READ-ONLY. Run in the Supabase SQL Editor before and after applying supabase/migrations/061_gift_generation_versions.sql.
-- Before: dependencies present (059 and 060), "not applied yet" for the version rule, nothing FAIL. After: everything present, nothing FAIL.
-- 061 replaces ONE function (gift_reserve_generation) with the same signature and changes no row. This script writes nothing.

select 'dependency: 059 (generation ledger)' as check_name,
       case when to_regclass('public.gift_generations') is not null and to_regclass('public.gift_free_grants') is not null
              and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_sessions' and column_name = 'flow')
              and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_preview_packs' and column_name = 'units')
            then 'present' else 'FAIL: apply 047-059 first' end as result, null::text as detail
union all
select 'dependency: 060 (selected effects, preview-unit allowance)',
       case when to_regclass('public.gift_pack_draws') is not null
              and to_regprocedure('public.gift_pack_remaining(uuid, uuid)') is not null
              and to_regprocedure('public.gift_reserve_previews(uuid, uuid, text, text[], int, int, int, int)') is not null
            then 'present' else 'FAIL: apply 060 first (061 refuses to install without it)' end, null
union all
select 'gift_reserve_generation: exactly one definition, the signature the code calls',
       case when (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'gift_reserve_generation') = 1
             and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'gift_reserve_generation'
                          and pg_get_function_identity_arguments(oid) = 'p_session uuid, p_user uuid, p_key text, p_product text, p_geometry text, p_aspect text, p_session_cap integer, p_photo_cap integer, p_24h_cap integer, p_total_cap integer, p_max_inflight integer'
                          and pg_get_function_result(oid) = 'TABLE(o_generation_id uuid, o_kind text, o_reused boolean, o_status text)')
            then 'present' else 'FAIL: unexpected signature or overloads; do not apply' end, null
union all
select 'version rule (3 per picture shape) installed',
       case when (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'gift_reserve_generation') like '%version_limit%' then 'installed' else 'not applied yet' end, null
union all
select 'version rule also guards the replay of a failed key',
       case when (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'gift_reserve_generation') like '%g.geometry_key%version_limit%' or (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'gift_reserve_generation') like '%id <> g.id%' then 'installed' else 'not applied yet' end, null
union all
select 'browser roles cannot call it (anon / authenticated: no execute; service_role: execute)',
       case when not has_function_privilege('anon', 'public.gift_reserve_generation(uuid, uuid, text, text, text, text, int, int, int, int, int)', 'execute')
             and not has_function_privilege('authenticated', 'public.gift_reserve_generation(uuid, uuid, text, text, text, text, int, int, int, int, int)', 'execute')
             and has_function_privilege('service_role', 'public.gift_reserve_generation(uuid, uuid, text, text, text, text, int, int, int, int, int)', 'execute')
            then 'ok' else 'FAIL: unexpected privileges' end, null
union all
select 'generations by status (061 must leave these counts unchanged)', (select coalesce(string_agg(status || '=' || n, ', ' order by status), 'none') from (select status, count(*) n from public.gift_generations group by status) t), null
union all
select 'sessions that already hold MORE than three non-failed versions of one shape (kept as they are; they cannot make another)',
       (select count(*)::text from (select session_id, geometry_key from public.gift_generations where status <> 'failed' and kind <> 'correction' group by 1, 2 having count(*) > 3) t), null
union all
select 'largest number of non-failed versions of one shape in any session (after 061 this can only fall or stay)',
       (select coalesce(max(n), 0)::text from (select count(*) n from public.gift_generations where status <> 'failed' and kind <> 'correction' group by session_id, geometry_key) t), null
union all
select 'free grants per generation (061 must leave these unchanged)', (select count(*)::text from public.gift_free_grants where generation_id is not null), null
union all
select 'packs by status (061 must leave these unchanged)', (select coalesce(string_agg(status || '=' || n, ', ' order by status), 'none') from (select status, count(*) n from public.gift_preview_packs group by status) t), null;
