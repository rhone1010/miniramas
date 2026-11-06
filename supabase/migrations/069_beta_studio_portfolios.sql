-- 069: Permit explicitly identified, payment-free studio preview portfolios.
-- PREPARED ONLY. Do not apply without separate approval.
-- Requires portfolios_origin_purchase_check from 048; independent of 068.
-- This schema exception does not activate beta or initiate generation.
-- The application must authorize beta creation and dispatch server-side.
-- No purchase, entitlement, credit, existing row, policy or grant is changed.
begin;
set local lock_timeout = '5s';

-- No IF EXISTS: a missing prerequisite must fail and roll back this transaction.
alter table public.portfolios drop constraint portfolios_origin_purchase_check;
alter table public.portfolios add constraint portfolios_origin_purchase_check check (
  (origin = 'discovery' and purchase_id is not null) or
  (origin = 'foyer' and purchase_id is null and series in ('portraits', 'pets') and size = 1 and delivery = 'preview' and free_unlocks = 0) or
  (origin = 'gift'  and purchase_id is null and series in ('portraits', 'pets', 'groups') and size = 1 and delivery = 'preview' and free_unlocks = 0) or
  coalesce((origin = 'beta' and purchase_id is null and user_id is not null
    and series in ('portraits', 'pets', 'groups') and size in (1, 4, 8, 16)
    and delivery = 'preview' and free_unlocks = 0), false)
);

commit;
