-- 073: let the owner's free-beta studio artwork enter the Print Shop (the My Collection entrance).
-- Replaces ONE function from 057; the only change is the ownership rule: unlocked, OR a portfolio with origin 'beta'.
-- Ownership by user, finished item and series checks are unchanged. No table or data changes. Requires 057 and 069.
-- Rollback: re-run the gift_create_collection_session definition in 057_gift_collection_entrance.sql.
begin;

create or replace function public.gift_create_collection_session(
  p_user uuid, p_owned_preview uuid, p_session uuid, p_batch uuid, p_gpreview uuid,
  p_source_path text, p_source_sha text, p_source_w int, p_source_h int, p_analysis jsonb, p_master_aspect text, p_expires timestamptz,
  p_master_path text, p_preview_path text, p_w int, p_h int)
returns table (o_session uuid, o_created boolean)
language plpgsql security definer set search_path = public as $$
declare led record; pf record; it record; pf_id uuid; item_slot int; existing uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('gift_collection:' || p_user::text || ':' || p_owned_preview::text, 0));

  select id, email, storage_path, unlocked_at into led from public.preview_ledger where id = p_owned_preview;
  if not found or led.storage_path is null or led.email is null or led.email !~ '^portfolio:[0-9a-f-]{36}:[0-9]+$' then raise exception 'artwork_not_found'; end if;
  pf_id := substring(led.email from 11 for 36)::uuid; item_slot := split_part(led.email, ':', 3)::int;
  select id, series, user_id, origin into pf from public.portfolios where id = pf_id;
  if not found or pf.user_id is distinct from p_user then raise exception 'artwork_not_found'; end if;
  -- Owned means unlocked, or the owner's own free-beta studio artwork (which My Collection already serves clean).
  if led.unlocked_at is null and pf.origin is distinct from 'beta' then raise exception 'artwork_not_found'; end if;
  select preset, status into it from public.portfolio_items where portfolio_id = pf.id and preview_id = p_owned_preview and slot = item_slot;
  if not found or it.status <> 'done' then raise exception 'artwork_not_found'; end if;
  if pf.series is null or pf.series not in ('portraits', 'pets', 'groups') then raise exception 'artwork_not_compatible'; end if;

  select s.id into existing from public.gift_sessions s where s.user_id = p_user and s.collection_preview_id = p_owned_preview and s.status = 'active' limit 1;
  if found then return query select existing, false; return; end if;

  insert into public.gift_sessions(id, user_id, status, source_path, source_sha256, source_width, source_height, series, analysis, lines, master_aspect, expires_at, unlock_portfolio_id, collection_preview_id)
    values (p_session, p_user, 'active', p_source_path, p_source_sha, p_source_w, p_source_h, pf.series, coalesce(p_analysis, '{}'::jsonb), '[]'::jsonb, p_master_aspect, p_expires, pf.id, p_owned_preview);
  insert into public.gift_batches(id, session_id, user_id, batch_index, kind, pack_id, idempotency_key, effect_ids)
    values (p_batch, p_session, p_user, 1, 'collection', null, 'collection:' || p_owned_preview::text, array[it.preset]);
  insert into public.gift_previews(id, batch_id, session_id, slot, effect_id, status, attempts, master_path, preview_path, width, height)
    values (p_gpreview, p_batch, p_session, 1, it.preset, 'ready', 0, p_master_path, p_preview_path, p_w, p_h);
  update public.gift_sessions set artwork_preview_id = p_gpreview where id = p_session;
  return query select p_session, true;
end $$;

revoke all on function public.gift_create_collection_session(uuid, uuid, uuid, uuid, uuid, text, text, int, int, jsonb, text, timestamptz, text, text, int, int) from public, anon, authenticated;
grant execute on function public.gift_create_collection_session(uuid, uuid, uuid, uuid, uuid, text, text, int, int, jsonb, text, timestamptz, text, text, int, int) to service_role;

commit;
