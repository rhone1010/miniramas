# Gift batches: only the effects the customer selects (migration 060)

Branch `cc/gift-selected-effects`, from `30c3d79a`. Nothing deployed, applied or charged. This changes the legacy six-preview flow (`flow = 'previews'`). The product-first generations flow (059) is unchanged except that it now shares one pack balance with it.

## The rule

- `POST /api/v1/gift/sessions/{id}/batches { idempotencyKey, effectIds }` generates **exactly** `effectIds`: 1 to 6, distinct, none already used in the session. Nothing is added. No selection, more than six, a repeat or an unknown effect is `400 invalid_effect_selection`; an effect already used is `400 effect_already_used`. `not_enough_effects` no longer exists.
- Allowance is counted in **previews**, not batches. Free: 12 per session (as before: two sets of six). A pack: 6 previews for $2.99. The account limits are the old numbers times six: 12 per photograph, 36 per 24 hours, 120 in total.
- A request uses free previews first, then the account's packs oldest first, and may split across them. If the allowance cannot cover **all** of it, it is refused whole (`402 payment_required`) and nothing is spent or generated.
- What is not used stays: after a refresh, a repeat of the request (same key, nothing spent), a new session of the same photograph (within the account limits) and any later request. A deleted session does not give back what was generated.

## What the client gets

- `POST .../batches` and `.../retry`: `batchSize` (previews actually generated) and `allowance` next to `batch` and `session`.
- `SessionView.allowance`: `{ free: { total, used, remaining, blockedReason }, paid: { remaining, packs }, remaining, maxBatchSize }`.
- `NextBatch.free` / `.paid` now carry `remaining` and `maxBatchSize`. `BatchView.size` is how many previews that batch holds.
- `402` body: `{ error, amountCents: 299, currency: 'USD', requested, allowance }`.
- The old `entitlement` is kept and still valid: `freeBatchesUsed` is the free previews used divided by six, rounded up; `freeAvailable` is `allowance.free.remaining > 0`; `paidPacksAvailable` is the number of packs with anything left.

**For Codex:** the product-first Wizard sends one effect and is unaffected. Anything that still posts to `/batches` must send `effectIds`; it can no longer rely on the server filling up to six. `public/gift-wizard/backend-contracts/gift/types.ts` is a copy of `lib/v1/gift/types.ts` and was **not** touched here; copy it when ready.

## Database (060, not applied)

Requires 047 to 059. Apply it **before** deploying the code: the code passes preview-unit limits under new parameter names (`p_*_previews`), so a database without 060 refuses the call instead of reading 12 as twelve free batches. Until then the session view falls back to the old read, in previews.

- `gift_batches`: `free_units`, `paid_units`; free and paid batches hold 1 to 6 effects (the old six-only check is replaced).
- `gift_free_grants.units` (existing rows are 6) and the new `gift_pack_draws` (a consumed pack is backfilled as one draw of all its units). A draw outlives its batch.
- `gift_pack_remaining`, `gift_allowance` (new); `gift_free_status`, `gift_reserve_batch` (replaced); `gift_generation_slot`, `gift_reserve_generation`, `gift_fail_generation`, `gift_generation_status` (059's functions with the shared pack arithmetic). One advisory lock per account serialises every allowance decision.
- Existing batches, previews, packs, grants, orders and compositions are unchanged. Idempotent; re-running 059 afterwards would undo the replaced 059 functions, so re-run 060.
- `docs/GOVERNANCE/gift-060-preflight-and-verify.sql` is the read-only check to run before and after.

## Verified

- `lib/v1/gift/migration-060.test.ts` (PGlite, real PostgreSQL): live-shaped data before the migration is preserved byte for byte; partial batches, replay, free-then-pack, splits across packs, all-or-nothing, the caps, deletion, the shared pack balance with generations, permissions, re-run.
- A throwaway multi-connection PostgreSQL 18 run: 24 concurrent requests on one photograph give exactly 12 free; 8 concurrent requests against one pack give exactly 3; a batch and a generation racing for the last pack preview give one winner; 10 identical concurrent requests give one batch.
- `lib/v1/gift`: all tests pass.
