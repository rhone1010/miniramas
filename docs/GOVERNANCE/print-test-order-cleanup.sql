-- print-test-order-cleanup.sql
--
-- Archives ALL existing print_orders and their associated pipeline jobs to
-- durable archive tables, then clears the live tables.
--
-- Context: every order in the system to date is a test order placed while
-- PRODIGI_ENV was 'sandbox'. No real fulfilment has occurred. The archive
-- tables are permanent; nothing is destroyed.
--
-- Run this BEFORE activating the pipeline (PRINT_UPSCALE_PIPELINE_ENABLED).
-- Running it after is also safe — the job rows will also be in the archive.
--
-- Prerequisites: migration 046 applied (print_asset_jobs exists).
-- Migrations 042/043 (print_order_notifications, print_fulfillment_retries)
-- are not yet applied, so those tables don't exist and need no cleanup here.
-- If run after 042/043, add matching archive+delete blocks for each.
--
-- Verify row counts after each section before committing.

begin;

-- ── 1. Archive print_asset_jobs ──────────────────────────────────────────────
-- Must go first: print_asset_jobs.order_id references print_orders.id.

create table if not exists public.print_asset_jobs_test_archive
  as select * from public.print_asset_jobs where false;

insert into public.print_asset_jobs_test_archive
  select * from public.print_asset_jobs;

-- Verify: archive count should equal live count
-- select count(*) from public.print_asset_jobs;
-- select count(*) from public.print_asset_jobs_test_archive;

delete from public.print_asset_jobs;

-- ── 2. Archive print_orders ──────────────────────────────────────────────────

create table if not exists public.print_orders_test_archive
  as select * from public.print_orders where false;

insert into public.print_orders_test_archive
  select * from public.print_orders;

-- Verify: archive count should equal live count
-- select count(*) from public.print_orders;
-- select count(*) from public.print_orders_test_archive;

delete from public.print_orders;

-- ── 3. Confirm ───────────────────────────────────────────────────────────────
-- After commit, run:
--   select count(*) from public.print_orders;             -- should be 0
--   select count(*) from public.print_orders_test_archive; -- should equal original count
--   select count(*) from public.print_asset_jobs;          -- should be 0
--   select count(*) from public.print_asset_jobs_test_archive; -- should equal original count

commit;
