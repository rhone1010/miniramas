-- 061: AT MOST THREE VERSIONS OF ONE PERSONALIZED PICTURE (the first picture and two free variations), enforced in the database.
--
-- NOT APPLIED. Requires 059 and 060. One function is replaced with the SAME signature (so a build that calls it never finds it missing, before, during or after this script); nothing is dropped,
-- renamed, backfilled or updated: no session, generation, grant, pack, order, composition or entitlement row is touched. Existing sessions that already hold more than three generations of one
-- shape keep every one of them; they simply cannot make another.
--
-- THE RULE
--   gift_reserve_generation raises 'version_limit' when the session already holds three generations of the requested picture shape (geometry_key) that are not failed: delivered ones and ones
--   still being made both count (they will be versions); a failed one does not (it was never delivered and released its allowance); the one free post-purchase correction (kind 'correction')
--   is not a version and is reserved by gift_reserve_correction, which is unchanged. A repeat of an earlier request (same idempotency key) is answered before this check, so replaying a delivered or
--   pending request is always safe; the replay of a FAILED key is a new attempt and needs a version slot like any other (refused, and left failed, when three other non-failed versions of its shape exist). The check runs under the same session row lock as the allowance, so concurrent requests cannot overshoot.
--   The allowance itself is unchanged: versions draw on the same free generations (six per session, within the account caps) and then on the $2.99 packs. There is no second credit system.

-- FAIL CLOSED: this body is 060's (it calls gift_pack_remaining and the 060 form of gift_generation_slot), so it must not be installed on a database that has only 059. Nothing is changed if 060 is absent.
do $$ begin
  if to_regclass('public.gift_generations') is null then raise exception '061 requires 059 (gift_generations is missing): apply 047 to 060 first'; end if;
  if to_regclass('public.gift_pack_draws') is null or to_regprocedure('public.gift_pack_remaining(uuid, uuid)') is null or to_regprocedure('public.gift_reserve_previews(uuid, uuid, text, text[], int, int, int, int)') is null
    then raise exception '061 requires 060 (gift_pack_draws / gift_pack_remaining / gift_reserve_previews are missing): apply 060 first'; end if;
end $$;

create or replace function public.gift_reserve_generation(p_session uuid, p_user uuid, p_key text, p_product text, p_geometry text, p_aspect text,
  p_session_cap int default 6, p_photo_cap int default 6, p_24h_cap int default 18, p_total_cap int default 60, p_max_inflight int default 2)
returns table (o_generation_id uuid, o_kind text, o_reused boolean, o_status text)
language plpgsql security definer set search_path = public as $$
declare s public.gift_sessions; o record; g public.gift_generations; eff text; k record; inflight int; new_id uuid;
begin
  select * into s from public.gift_sessions where id = p_session for update;
  if not found or s.user_id <> p_user then raise exception 'session_not_found'; end if;
  if s.status <> 'active' or (s.expires_at < now() and s.pinned_at is null) then raise exception 'session_expired'; end if;
  if s.flow <> 'generations' and s.collection_preview_id is null then raise exception 'flow_not_generations'; end if;
  if s.refunded_at is not null then raise exception 'order_refunded'; end if;
  if s.refund_requested_at is not null then raise exception 'refund_pending'; end if;
  if s.order_id is not null then
    select status::text as status into o from public.print_orders where id = s.order_id;
    if found and o.status not in ('created', 'awaiting_artwork', 'cancelled') then raise exception 'order_not_awaiting_artwork'; end if;
  end if;
  if s.artwork_preview_id is null then raise exception 'effect_not_chosen'; end if;
  select gp.effect_id into eff from public.gift_previews gp where gp.id = s.artwork_preview_id;
  if p_key is null or length(p_key) not between 8 and 80 then raise exception 'invalid_idempotency_key'; end if;

  select * into g from public.gift_generations where session_id = p_session and idempotency_key = p_key;
  if found then
    if g.status = 'failed' then                                   -- a retry of a failed one: it must find a slot again (a failure released its own)
      -- ...and a version slot: replaying a failed key may not bring the session above three non-failed versions of this shape (a post-purchase correction is not a version).
      if g.kind <> 'correction' and (select count(*) from public.gift_generations where session_id = p_session and geometry_key = g.geometry_key and status <> 'failed' and kind <> 'correction' and id <> g.id) >= 3 then raise exception 'version_limit'; end if;
      select * into k from public.gift_generation_slot(p_session, p_user, g.id, p_session_cap, p_photo_cap, p_24h_cap, p_total_cap);
      update public.gift_generations set status = 'pending', kind = k.o_kind, pack_id = k.o_pack, error = null, lease_until = null, updated_at = now() where id = g.id;
      if k.o_kind = 'free' then insert into public.gift_free_grants(user_id, source_sha256, session_id, generation_id) values (p_user, s.source_sha256, p_session, g.id); end if;
      if k.o_pack is not null and public.gift_pack_remaining(k.o_pack) <= 0 then update public.gift_preview_packs set status = 'consumed', consumed_at = now() where id = k.o_pack; end if;
      return query select g.id, k.o_kind, true, 'pending'::text; return;
    end if;
    return query select g.id, g.kind, true, g.status; return;
  end if;

  select count(*) into inflight from public.gift_generations where session_id = p_session and (status = 'pending' or (status = 'generating' and lease_until > now()));
  if inflight >= p_max_inflight then raise exception 'generation_in_progress'; end if;
  -- At most 3 versions of one picture shape per session (the first picture and two free variations): every generation of this shape that is not failed counts, delivered or still being made.
  -- The session row is locked above, so two requests at once cannot both see room for the last one. A post-purchase correction is not a version.
  if (select count(*) from public.gift_generations where session_id = p_session and geometry_key = p_geometry and status <> 'failed' and kind <> 'correction') >= 3 then raise exception 'version_limit'; end if;

  select * into k from public.gift_generation_slot(p_session, p_user, null, p_session_cap, p_photo_cap, p_24h_cap, p_total_cap);
  insert into public.gift_generations(session_id, user_id, anchor_id, effect_id, product_id, geometry_key, aspect, kind, pack_id, idempotency_key)
    values (p_session, p_user, s.artwork_preview_id, eff, p_product, p_geometry, p_aspect, k.o_kind, k.o_pack, p_key) returning id into new_id;
  if k.o_kind = 'free' then insert into public.gift_free_grants(user_id, source_sha256, session_id, generation_id) values (p_user, s.source_sha256, p_session, new_id); end if;
  if k.o_pack is not null and public.gift_pack_remaining(k.o_pack) <= 0 then update public.gift_preview_packs set status = 'consumed', consumed_at = now() where id = k.o_pack; end if;
  update public.gift_sessions set last_activity_at = now(),
    expires_at = least(created_at + interval '30 days', greatest(expires_at, now() + interval '7 days')) where id = p_session and pinned_at is null;
  update public.gift_sessions set last_activity_at = now() where id = p_session and pinned_at is not null;
  return query select new_id, k.o_kind, false, 'pending'::text;
end $$;

revoke all on function public.gift_reserve_generation(uuid, uuid, text, text, text, text, int, int, int, int, int) from public, anon, authenticated;
grant execute on function public.gift_reserve_generation(uuid, uuid, text, text, text, text, int, int, int, int, int) to service_role;
