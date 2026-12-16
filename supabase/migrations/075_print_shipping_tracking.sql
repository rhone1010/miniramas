-- 075_print_shipping_tracking.sql
--
-- Adds two columns to print_orders to support Prodigi callback sync:
--
--   prodigi_shipments        — JSONB array of all shipment records for the order.
--                              The main tracking fields (shipping_carrier, tracking_number,
--                              tracking_url) hold the first shipment's data for fast reads;
--                              this column stores the full picture for multi-shipment orders.
--
--   prodigi_last_synced_at   — Timestamp of the last Prodigi API fetch for this order.
--                              Used by the reconciliation query to skip orders synced recently
--                              and to prioritise orders that have never been synced.
--
-- Also adds awaiting_artwork to the print_order_status enum if the live database does not
-- already have it (the TypeScript type has had it for some time; the enum did not).
--
-- Safe to apply to a live database: both columns are nullable with no default effect on
-- existing rows; the index is non-exclusive; the enum value is a no-op where already present.
begin;

alter type public.print_order_status add value if not exists 'awaiting_artwork';

alter table public.print_orders
  add column if not exists prodigi_shipments       jsonb,
  add column if not exists prodigi_last_synced_at  timestamptz;

-- Partial index for the reconciliation query: only rows awaiting Prodigi updates.
create index if not exists print_orders_placed_sync
  on public.print_orders (prodigi_last_synced_at nulls first)
  where status in ('placed', 'in_production') and prodigi_order_id is not null;

commit;
