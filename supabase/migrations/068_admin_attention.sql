-- 068: Admin "Needs attention": READ-ONLY evidence for unresolved customer-impacting failures.
--
-- NOT APPLIED until you run it. Apply AFTER 064-067. Functions only: no table, column, policy or data is touched. Re-runnable.
--
-- WHAT IT IS. One function, public.panel_attention(), returning one jsonb document of EVIDENCE rows. It does not decide severity: that
-- is done in lib/admin/attention.ts (pure, tested), so a threshold change is a code change, not a migration. It has NO date range:
-- an unresolved incident stays visible however long ago it happened. State-based, so a record that is repaired simply stops appearing.
--
-- WHAT COUNTS AS EVIDENCE (never an order status alone):
--   print_orders       paid_at AND stripe_payment_intent recorded = payment confirmed; the provider reference and placed_at show whether it
--                      reached the print provider. Status 'error' with no paid_at is reported with payment UNVERIFIED.
--   purchases          status 'paid' for a CREDITS sku with no credit_ledger row (reason 'purchase', ref_id = the Stripe session), or for a
--                      single/bundle sku with no entitlements row: paid, but nothing was delivered or made accessible. Grace: 10 minutes.
--   gift_generations   PAID or CORRECTION generations that failed with no later ready result for the same product and effect, or that
--                      have been pending/generating for more than 15 minutes. Free generations are never included.
--   print_asset_jobs   the latest revision of each item, on a PAID order, that failed / was rejected / is awaiting review, or that
--                      has made no progress for 30 minutes.
-- Each source is read inside its own exception block. A source this database cannot read (a table or column that does not exist yet)
-- is reported as blocks.<name> = 'unavailable' and its rows are empty: the Admin then says "not checked", never "all clear".
-- No customer secret is returned: payment and provider references come back as booleans only.
begin;

create or replace function public.panel_attention()
returns jsonb language plpgsql stable set plan_cache_mode = force_custom_plan as $fn$
declare
  v_blocks    jsonb := '{"orders":"ok","purchases":"ok","gift":"ok","assets":"ok","tracking":"ok"}'::jsonb;
  v_orders    jsonb := '[]'::jsonb;
  v_purchases jsonb := '[]'::jsonb;
  v_gift      jsonb := '[]'::jsonb;
  v_assets    jsonb := '[]'::jsonb;
  v_tracked   jsonb := '{}'::jsonb;
begin
  -- Print orders that are in error, held, waiting, paid-but-not-placed, or placed and not shipped for days.
  begin
    select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_at desc), '[]'::jsonb) into v_orders from (
      select o.id, o.status::text as status, o.created_at, o.paid_at, o.placed_at, o.shipped_at, o.updated_at,
             o.customer_email, o.owner_key, o.retail_total_cents,
             (o.prodigi_order_id is not null)   as has_provider_ref,
             (o.stripe_payment_intent is not null) as has_payment_ref,
             left(o.error_message, 240)         as error_message,
             coalesce(o.paid_at, o.created_at)  as sort_at
      from public.print_orders o
      where o.status::text in ('error', 'withheld', 'awaiting_artwork')
         or (o.paid_at is not null and o.status::text in ('paid', 'created') and o.placed_at is null and o.prodigi_order_id is null)
         or (o.status::text in ('placed', 'in_production') and o.shipped_at is null and coalesce(o.placed_at, o.paid_at) < now() - interval '5 days')
      order by coalesce(o.paid_at, o.created_at) desc limit 200) x;
  exception when undefined_table or undefined_column or invalid_text_representation then
    v_blocks := jsonb_set(v_blocks, '{orders}', '"unavailable"');
  end;

  -- Paid purchases where nothing reached the customer.
  begin
    select coalesce(jsonb_agg(to_jsonb(x) order by x.paid_at desc), '[]'::jsonb) into v_purchases from (
      select p.id, p.paid_at, p.amount_cents, p.sku_id, s.kind as sku_kind,
             (p.stripe_charge_id is not null) as has_charge,
             coalesce(im.email, p.guest_email) as email, p.user_id,
             case when s.kind = 'credits' then 'credits_not_granted' else 'no_entitlement' end as gap
      from public.purchases p
      left join public.skus s on s.id = p.sku_id
      left join lateral (select m.email from public.identity_map m where m.user_id = p.user_id limit 1) im on true
      where p.status = 'paid' and p.paid_at < now() - interval '10 minutes'
        and ( (s.kind = 'credits' and not exists (select 1 from public.credit_ledger l where l.reason = 'purchase' and l.ref_id = p.stripe_session_id))
           or (s.kind is distinct from 'credits' and not exists (select 1 from public.entitlements e where e.purchase_id = p.id)) )
      order by p.paid_at desc limit 100) x;
  exception when undefined_table or undefined_column then
    v_blocks := jsonb_set(v_blocks, '{purchases}', '"unavailable"');
  end;

  -- Paid Gift Shop generations that failed (and were not redone) or stalled.
  begin
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) into v_gift from (
      select g.id as generation_id, g.session_id, g.product_id, g.effect_id, g.kind, g.status, g.created_at, g.updated_at,
             left(g.error, 200) as error, pk.status as pack_status, pk.paid_at as pack_paid_at,
             (gs.order_id is not null) as session_has_order, im.email
      from public.gift_generations g
      left join public.gift_preview_packs pk on pk.id = g.pack_id
      left join public.gift_sessions gs on gs.id = g.session_id
      left join lateral (select m.email from public.identity_map m where m.user_id = g.user_id limit 1) im on true
      where g.kind in ('paid', 'correction')
        and ( (g.status = 'failed' and not exists (select 1 from public.gift_generations r
                 where r.session_id = g.session_id and r.product_id = g.product_id and r.effect_id = g.effect_id
                   and r.status = 'ready' and r.created_at >= g.created_at))
           or (g.status in ('pending', 'generating') and g.updated_at < now() - interval '15 minutes') )
      order by g.created_at desc limit 100) x;
  exception when undefined_table or undefined_column then
    v_blocks := jsonb_set(v_blocks, '{gift}', '"unavailable"');
  end;

  -- Print artwork jobs (the latest revision of each item) that failed, await review, or stalled, on a paid order.
  begin
    select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at), '[]'::jsonb) into v_assets from (
      select j.order_id, j.item_index, j.status, left(j.error, 200) as error, j.updated_at, j.attempts, o.customer_email,
             (o.stripe_payment_intent is not null) as has_payment_ref
      from (select distinct on (a.order_id, a.item_index) a.* from public.print_asset_jobs a order by a.order_id, a.item_index, a.revision desc) j
      join public.print_orders o on o.id = j.order_id
      where o.paid_at is not null and o.status::text not in ('cancelled', 'delivered', 'shipped')
        and ( j.status in ('failed', 'rejected', 'review')
           or (j.status in ('queued', 'preparing', 'ready_to_submit', 'submitting', 'upscaling', 'finishing', 'qa') and j.updated_at < now() - interval '30 minutes') )
      order by j.updated_at limit 100) x;
  exception when undefined_table or undefined_column then
    v_blocks := jsonb_set(v_blocks, '{assets}', '"unavailable"');
  end;

  -- Which funnel events have EVER been recorded, so the Overview can tell "not tracked yet" from a real zero.
  begin
    select coalesce(jsonb_object_agg(t.name, t.first_at), '{}'::jsonb) into v_tracked from (
      select e.name, min(e.created_at) as first_at from public.events e
      where e.name in ('session_start', 'series_view', 'upload_complete', 'effect_add', 'checkout_open', 'purchase_complete')
      group by e.name) t;
  exception when undefined_table or undefined_column then
    v_blocks := jsonb_set(v_blocks, '{tracking}', '"unavailable"');
  end;

  return jsonb_build_object('generated_at', now(), 'blocks', v_blocks, 'orders', v_orders, 'purchases', v_purchases,
                            'gift', v_gift, 'assets', v_assets, 'tracked', v_tracked);
end
$fn$;

-- service_role only, as in 054.
revoke all on function public.panel_attention() from public, anon, authenticated;
grant execute on function public.panel_attention() to service_role;

commit;
