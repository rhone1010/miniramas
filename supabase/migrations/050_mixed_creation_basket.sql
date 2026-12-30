-- 050_mixed_creation_basket.sql
--
-- Rev 16 mixed-cabinet creation basket.
--
-- LOCAL REVIEW REVISION, 2026-12-30. Not applied. Dev-only;
-- not active in production until commercial approval.
--
-- Creates seven new tables that form the creation purchase lifecycle:
--
--   creation_baskets         — one open basket per checkout attempt
--   creation_basket_lines    — one configured creation request per line
--   creation_quotes          — server-authoritative price quote (15-min TTL)
--   creation_orders          — paid order record (links basket ↔ Stripe session)
--   creation_batches         — fan-out batch created after verified payment
--   creation_jobs            — one independent rendering job per basket line
--   creation_treasures       — completed artwork row, owned by customer
--
-- All tables are SERVICE ROLE ONLY: RLS on, no policies, all other roles revoked.
-- No existing tables are altered. No existing RLS policies are changed.
-- Discount is configured but NOT activated (active=false kill-switch in app layer).
-- Foreign key to auth.users cascades delete so orphan rows never accumulate.
--
-- Depends on: auth.users, public.skus (existing).

begin;

-- ── Enum types ────────────────────────────────────────────────────────────────

create type public.creation_basket_status as enum (
  'open',
  'checked_out',
  'paid',
  'expired'
);

create type public.creation_source_validation_state as enum (
  'pending',
  'valid',
  'expired',
  'rejected'
);

create type public.creation_quote_eligibility as enum (
  'eligible',
  'ineligible'
);

create type public.creation_order_payment_status as enum (
  'pending',
  'paid',
  'failed',
  'refunded'
);

create type public.creation_job_status as enum (
  'queued',
  'creating',
  'retrying',
  'ready',
  'failed',
  'canceled',
  'refunded'
);

create type public.creation_treasure_access_state as enum (
  'active',
  'expired',
  'refunded'
);

-- ── 1. CREATION_BASKETS ───────────────────────────────────────────────────────
--
-- One basket per checkout attempt. Status flips:
--   open → checked_out (at Stripe session creation)
--   checked_out → paid  (at webhook confirmation)
-- A basket may also expire if abandoned.

create table public.creation_baskets (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  currency    text not null default 'USD'
              check (currency = upper(currency) and length(currency) = 3),
  status      public.creation_basket_status not null default 'open',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index creation_baskets_owner_status_idx
  on public.creation_baskets(owner_id, status);

alter table public.creation_baskets enable row level security;
revoke all on public.creation_baskets from public, anon, authenticated;
grant all on public.creation_baskets to service_role;

-- ── 2. CREATION_BASKET_LINES ──────────────────────────────────────────────────
--
-- One row per configured creation request inside an open basket.
-- add_intent_idempotency_key is a client-generated UUID that prevents silent
-- double-add on network retry. Unique per basket.
--
-- Price columns (gross_minor, discount_minor, net_minor) are null until a quote
-- is computed, then backfilled by the quote engine for display convenience only.
-- Authoritative amounts live in creation_quotes.line_amounts.

create table public.creation_basket_lines (
  id                           uuid primary key default gen_random_uuid(),
  basket_id                    uuid not null
                               references public.creation_baskets(id) on delete cascade,
  add_intent_idempotency_key   text not null,
  cabinet_id                   text not null,
  effect_id                    text not null,
  variant_id                   text,
  digital_sku_id               text not null references public.skus(id),
  configuration_snapshot       jsonb not null default '{}',
  configuration_version        integer not null default 1 check (configuration_version >= 1),
  source_ref_snapshot          jsonb not null default '[]',
  source_validation_state      public.creation_source_validation_state not null default 'pending',
  source_expires_at            timestamptz,
  quote_eligibility            public.creation_quote_eligibility not null default 'eligible',
  -- Display-only cached amounts; authoritative amounts are in creation_quotes.line_amounts.
  gross_minor                  integer check (gross_minor >= 0),
  discount_minor               integer check (discount_minor >= 0),
  net_minor                    integer check (net_minor >= 0),
  created_at                   timestamptz not null default now(),

  unique (basket_id, add_intent_idempotency_key)
);

create index creation_basket_lines_basket_idx
  on public.creation_basket_lines(basket_id);

alter table public.creation_basket_lines enable row level security;
revoke all on public.creation_basket_lines from public, anon, authenticated;
grant all on public.creation_basket_lines to service_role;

-- ── 3. CREATION_QUOTES ───────────────────────────────────────────────────────
--
-- Server-authoritative price quote. Never modified after insert; a new row
-- is created on recompute. Stale quotes are invalidated by setting expires_at
-- to now(). The quote engine reads the most recent non-expired row.
--
-- discount_basis_points reflects the tier actually applied (0 when discounts
-- are not active). line_amounts is the per-line breakdown as a JSON array of
-- { lineId, grossMinor, discountMinor, netMinor }.

create table public.creation_quotes (
  id                     uuid primary key default gen_random_uuid(),
  basket_id              uuid not null
                         references public.creation_baskets(id) on delete cascade,
  pricing_version        integer not null default 1,
  discount_rule_version  integer not null default 1,
  currency               text not null default 'USD',
  eligible_line_count    integer not null check (eligible_line_count >= 0),
  discount_basis_points  integer not null check (discount_basis_points between 0 and 10000),
  subtotal_minor         integer not null check (subtotal_minor >= 0),
  savings_minor          integer not null check (savings_minor >= 0),
  tax_minor              integer not null default 0 check (tax_minor >= 0),
  total_minor            integer not null check (total_minor >= 0),
  line_amounts           jsonb not null default '[]',
  expires_at             timestamptz not null,
  created_at             timestamptz not null default now()
);

create index creation_quotes_basket_expires_idx
  on public.creation_quotes(basket_id, expires_at desc);

alter table public.creation_quotes enable row level security;
revoke all on public.creation_quotes from public, anon, authenticated;
grant all on public.creation_quotes to service_role;

-- ── 4. CREATION_ORDERS ───────────────────────────────────────────────────────
--
-- Created at Stripe session creation; payment_status flips to 'paid' at
-- confirmed webhook delivery. quote_snapshot is a copy of the quote at time
-- of purchase — authoritative for billing, never updated after payment.
--
-- basket_id is nullable to allow order records to be created before the basket
-- row is confirmed paid (defensive), and in recovery scenarios.

create table public.creation_orders (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references auth.users(id) on delete cascade,
  basket_id           uuid references public.creation_baskets(id) on delete set null,
  quote_snapshot      jsonb not null,
  stripe_session_id   text not null unique,
  stripe_charge_id    text,
  payment_status      public.creation_order_payment_status not null default 'pending',
  paid_at             timestamptz,
  created_at          timestamptz not null default now()
);

create index creation_orders_owner_idx
  on public.creation_orders(owner_id);
create index creation_orders_basket_idx
  on public.creation_orders(basket_id);
create index creation_orders_stripe_session_idx
  on public.creation_orders(stripe_session_id);

alter table public.creation_orders enable row level security;
revoke all on public.creation_orders from public, anon, authenticated;
grant all on public.creation_orders to service_role;

-- ── 5. CREATION_BATCHES ──────────────────────────────────────────────────────
--
-- Created by activateCreationBatch after verified payment. One batch per order.
-- logical_job_ids is a convenience cache; source of truth is creation_jobs.batch_id.
-- notify_on_complete drives the completion notification preference set at
-- checkout and updated by the customer.
--
-- Unique constraint on order_id prevents double-dispatch from webhook replay.

create table public.creation_batches (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null unique
                      references public.creation_orders(id) on delete cascade,
  owner_id            uuid not null references auth.users(id) on delete cascade,
  submitted_at        timestamptz,
  logical_job_ids     uuid[] not null default '{}',
  notify_on_complete  boolean not null default false,
  created_at          timestamptz not null default now()
);

create index creation_batches_owner_idx
  on public.creation_batches(owner_id, created_at desc);

alter table public.creation_batches enable row level security;
revoke all on public.creation_batches from public, anon, authenticated;
grant all on public.creation_batches to service_role;

-- ── 6. CREATION_JOBS ─────────────────────────────────────────────────────────
--
-- One logical rendering job per paid basket line. Retries and provider-pass
-- changes update this row; they do NOT create new rows.
--
-- Unique index on (order_line_id, generation_intent_version) is the idempotency
-- guard. generation_intent_version is 1 for the original; it increments only if
-- the generation parameters are commercially authorised to change (e.g. a
-- replacement after a failed creation).
--
-- output_ref is the scoped storage path of the completed asset (null until ready).
-- recovery_status is a free-form tag written on failure for support triage.

create table public.creation_jobs (
  id                          uuid primary key,
  batch_id                    uuid not null
                              references public.creation_batches(id) on delete cascade,
  order_line_id               uuid not null
                              references public.creation_basket_lines(id) on delete restrict,
  generation_intent_version   integer not null default 1 check (generation_intent_version >= 1),
  config_snapshot             jsonb not null default '{}',
  status                      public.creation_job_status not null default 'queued',
  output_ref                  text,
  recovery_status             text,
  attempts                    integer not null default 0 check (attempts >= 0),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),

  unique (order_line_id, generation_intent_version)
);

create index creation_jobs_batch_idx
  on public.creation_jobs(batch_id);
create index creation_jobs_status_idx
  on public.creation_jobs(status)
  where status in ('queued', 'creating', 'retrying', 'failed');

alter table public.creation_jobs enable row level security;
revoke all on public.creation_jobs from public, anon, authenticated;
grant all on public.creation_jobs to service_role;

-- ── 7. CREATION_TREASURES ────────────────────────────────────────────────────
--
-- Created when a job completes (markJobReady). Reveal state is independent of
-- render state and billing. revealed_at null = not yet revealed by the customer.
--
-- Unique on job_id: markJobReady is idempotent — a duplicate call sees the
-- unique-violation and skips the insert.
--
-- access_state: active = normally accessible; expired = TTL lapsed (future);
-- refunded = customer received a refund, asset access revoked.

create table public.creation_treasures (
  id                   uuid primary key default gen_random_uuid(),
  owner_id             uuid not null references auth.users(id) on delete cascade,
  job_id               uuid not null unique
                       references public.creation_jobs(id) on delete restrict,
  order_line_id        uuid not null
                       references public.creation_basket_lines(id) on delete restrict,
  cabinet_id           text not null,
  asset_ref            text not null,
  native_aspect_ratio  text not null,
  ready_at             timestamptz not null,
  revealed_at          timestamptz,
  access_state         public.creation_treasure_access_state not null default 'active',
  created_at           timestamptz not null default now()
);

create index creation_treasures_owner_idx
  on public.creation_treasures(owner_id, ready_at desc);
create index creation_treasures_unrevealed_idx
  on public.creation_treasures(owner_id)
  where revealed_at is null and access_state = 'active';

alter table public.creation_treasures enable row level security;
revoke all on public.creation_treasures from public, anon, authenticated;
grant all on public.creation_treasures to service_role;

commit;
