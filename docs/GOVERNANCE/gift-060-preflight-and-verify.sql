-- READ-ONLY. Run in the Supabase SQL Editor before and after applying supabase/migrations/060_gift_selected_effects.sql.
-- Before: dependencies present, "not applied yet" for the new objects, nothing FAIL. After: everything present, nothing FAIL.
-- 060 changes no existing row's meaning. It adds gift_batches.free_units / paid_units, gift_free_grants.units and the table gift_pack_draws, replaces the gift_batches effects check
-- (free and paid batches may hold 1 to 6 effects), and adds gift_free_counts / gift_free_previews / gift_reserve_previews / gift_allowance, KEEPS gift_free_status and gift_reserve_batch (same signature, now translating batches to previews, so the build already deployed keeps working) and replaces four 059 generation functions so allowances are counted in previews.
select 'dependency: 047 to 059 objects' as check_name,
       case when to_regclass('public.gift_sessions') is not null and to_regclass('public.gift_batches') is not null and to_regclass('public.gift_previews') is not null
             and to_regclass('public.gift_free_grants') is not null and to_regclass('public.gift_preview_packs') is not null and to_regclass('public.gift_generations') is not null
             and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_preview_packs' and column_name = 'units')
            then 'present' else 'FAIL: apply 047-059 first' end as result,
       null::text as detail
union all
select 'batch columns free_units / paid_units', case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_batches' and column_name = 'free_units')
                                                  and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_batches' and column_name = 'paid_units') then 'present' else 'not applied yet' end, null
union all
select 'gift_free_grants.units', case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_free_grants' and column_name = 'units') then 'present' else 'not applied yet' end, null
union all
select 'gift_pack_draws table', case when to_regclass('public.gift_pack_draws') is not null then 'present' else 'not applied yet' end, null
union all
select 'batch effects check', case when exists (select 1 from pg_constraint where conrelid = to_regclass('public.gift_batches') and conname = 'gift_batches_effects_check_060') then 'present (1 to 6)'
                                   when exists (select 1 from pg_constraint where conrelid = to_regclass('public.gift_batches') and conname = 'gift_batches_effects_check_059') then 'not applied yet (059: exactly 6)'
                                   else 'FAIL: unexpected gift_batches checks; do not apply' end, null
union all
select 'existing free and paid batches that hold six effects (060 leaves them exactly as they are; after it, smaller ones are new)',
       (select count(*) filter (where cardinality(effect_ids) = 6)::text || ' of ' || count(*)::text from public.gift_batches where kind in ('free', 'paid')), null
union all
select 'existing batches by kind', (select coalesce(string_agg(kind || '=' || n, ', ' order by kind), 'none') from (select kind, count(*) n from public.gift_batches group by kind) t), null
union all
select 'existing preview packs by status (060 must leave these counts unchanged)', (select coalesce(string_agg(status || '=' || n, ', ' order by status), 'none') from (select status, count(*) n from public.gift_preview_packs group by status) t), null
union all
select 'packs consumed by a six-preview batch (each becomes one draw of all its units)', (select count(*)::text from public.gift_preview_packs where consumed_batch_id is not null), null
union all
select 'pack draws recorded (after: expected to equal the line above until the feature is used)',
       case when to_regclass('public.gift_pack_draws') is not null then (xpath('/row/c/text()', query_to_xml('select count(*) as c from public.gift_pack_draws', false, true, '')))[1]::text else 'not applied yet' end, null
union all
select 'free grants by size (after: batch grants are 6 previews, generation grants 1)',
       case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gift_free_grants' and column_name = 'units')
            then (select coalesce(string_agg(k || '/' || u || '=' || n, ', ' order by k, u), 'none') from (select case when generation_id is null then 'batch' else 'generation' end k, to_jsonb(g)->>'units' u, count(*) n from public.gift_free_grants g group by 1, 2) t)
            else (select count(*)::text || ' grants (each one old batch)' from public.gift_free_grants) end, null
union all
select 'a pack never holds less than nothing, and nothing over-drawn (after; expected 0)',
       case when to_regclass('public.gift_pack_draws') is null then 'not applied yet'
            else (xpath('/row/c/text()', query_to_xml('select count(*) as c from public.gift_preview_packs p where p.units - (select count(*) from public.gift_generations g where g.pack_id = p.id and g.status <> ''failed'') - (select coalesce(sum(d.units), 0) from public.gift_pack_draws d where d.pack_id = p.id) < 0', false, true, '')))[1]::text end, null
union all
select 'functions: pack_remaining, allowance, free_counts, free_previews, reserve_previews, free_status, reserve_batch',
       (select count(*)::text || ' of 7 present' from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('gift_pack_remaining', 'gift_allowance', 'gift_free_counts', 'gift_free_previews', 'gift_reserve_previews', 'gift_free_status', 'gift_reserve_batch')), '(before: 2 of 7, the two older ones; after: 7 of 7)'
union all
select 'older functions keep 050''s exact signature and result (the deployed build calls them; expected: present, before and after)',
       case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'gift_reserve_batch') = 1
             and (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'gift_free_status') = 1
             and exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'gift_reserve_batch'
                          and pg_get_function_identity_arguments(p.oid) = 'p_session uuid, p_user uuid, p_key text, p_effects text[], p_session_cap integer, p_photo_cap integer, p_24h_cap integer, p_total_cap integer'
                          and pg_get_function_result(p.oid) = 'TABLE(o_batch_id uuid, o_batch_index integer, o_kind text, o_reused boolean)')
             and exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'gift_free_status'
                          and pg_get_function_identity_arguments(p.oid) = 'p_session uuid, p_user uuid, p_session_cap integer, p_photo_cap integer, p_24h_cap integer, p_total_cap integer'
                          and pg_get_function_result(p.oid) = 'TABLE(o_available boolean, o_used_in_session integer, o_reason text)')
            then 'present' else 'FAIL: unexpected signature or overloads; do not apply' end, null
union all
select 'older functions translate to preview units (after: translating; before: original bodies)',
       case when (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'gift_reserve_batch') like '%gift_reserve_previews%'
             and (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'gift_free_status') like '%gift_free_counts%' then 'translating'
            else 'original (not applied yet)' end, null
union all
select 'no function name has two definitions (so no RPC call can resolve to the wrong one; expected 0)',
       (select count(*)::text from (select proname from pg_proc where pronamespace = 'public'::regnamespace
          and proname in ('gift_pack_remaining', 'gift_allowance', 'gift_free_counts', 'gift_free_previews', 'gift_reserve_previews', 'gift_free_status', 'gift_reserve_batch',
                          'gift_generation_slot', 'gift_reserve_generation', 'gift_fail_generation', 'gift_generation_status') group by proname having count(*) > 1) t), null
union all
select 'browser roles cannot read gift_pack_draws or execute the new functions',
       case when to_regclass('public.gift_pack_draws') is null then 'not applied yet'
            when has_table_privilege('anon', 'public.gift_pack_draws', 'select') or has_table_privilege('authenticated', 'public.gift_pack_draws', 'select')
              or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                          where n.nspname = 'public' and p.proname in ('gift_pack_remaining', 'gift_allowance', 'gift_free_counts', 'gift_free_previews', 'gift_reserve_previews', 'gift_free_status', 'gift_reserve_batch')
                            and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) then 'FAIL: a browser role has access'
            else 'ok' end, null;
