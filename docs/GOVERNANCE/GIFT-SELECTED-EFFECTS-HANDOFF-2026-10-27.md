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

## Database (060, not applied anywhere)

Requires 047 to 059. **One file, one execution, any order against the deploy.** 060 keeps the two functions the build already deployed calls (`gift_reserve_batch`, `gift_free_status`: same signature, parameter names, defaults and result columns, caps still in batches). Their bodies now translate: caps times six = previews, "a free batch is available" = at least six previews left, a reservation = the new function with the same six effects. Nothing is dropped or renamed, so the deployed build never loses a function, and old and new callers draw on **one** allowance and **one** pack balance.

| Caller | Functions | Caps |
|---|---|---|
| Build deployed now | `gift_reserve_batch`, `gift_free_status` (kept, translating) | batches: 2, 2, 6, 20 |
| This change | `gift_reserve_previews`, `gift_free_previews`, `gift_allowance` (new) | previews: 12, 12, 36, 120 |

Different names, so no call can resolve to the wrong function (each name has exactly one definition). The new build against a database without 060 is refused (`Could not find the function`), never read as batch caps: it fails closed. The session view then falls back to the old status read, in previews.

- `gift_batches`: `free_units`, `paid_units`; free and paid batches hold 1 to 6 effects (the old six-only check is replaced, after the translating functions are in place).
- `gift_free_grants.units` (existing rows are 6) and the new `gift_pack_draws` (a consumed pack is backfilled as one draw of all its units). A draw outlives its batch.
- New: `gift_pack_remaining`, `gift_free_counts`, `gift_free_previews`, `gift_reserve_previews`, `gift_allowance`. Replaced with the same signatures: `gift_generation_slot`, `gift_reserve_generation`, `gift_fail_generation`, `gift_generation_status` (059's, with the shared pack arithmetic). One advisory lock per account serialises every allowance decision.
- Three small triggers complete a row written by an old function body that was still running when the script committed (a call that waited on a table lock): units on the batch, the grant size, the pack's draw. Found by a real-PostgreSQL cut-over test (1 call in about 13,500 failed without them). They can be dropped once no older build is deployed.
- Existing batches, previews, packs, grants, orders and compositions are unchanged. Idempotent: a second or third run changes no row.
- **Do not re-run 059 after 060.** It re-adds its six-effect check, which refuses any partial batch (the refusal is whole; nothing changes), and it restores 059's generation bodies. If it was run, run 060 again.
- `docs/GOVERNANCE/gift-060-preflight-and-verify.sql` is the read-only check to run before and after; it also confirms the two older functions have exactly 050's signature (so the replacement cannot fail) and that no function name has two definitions.

### Order, and prerequisites

1. **Confirm the database identity.** The Supabase project behind the release deployment (Preview and Production) must be the one you intend to change; Preview may share Production's. Compare `NEXT_PUBLIC_SUPABASE_URL` in the Vercel project's Preview and Production environments.
2. **Back up / point-in-time-recovery marker.** Note the time (Supabase dashboard: Database, Backups). 060 only adds and replaces, but this is a live database.
3. **Preflight.** Run `gift-060-preflight-and-verify.sql` in the SQL editor. Expect: every row `present` or `not applied yet`, no `FAIL`; "older functions keep 050's exact signature" = `present`; "no function name has two definitions" = `0`.
4. **Apply** `supabase/migrations/060_gift_selected_effects.sql`: paste the whole file, run it **once**, do not wrap it in `begin`/`commit`. No other step is needed, and it may run while the current build is serving traffic.
5. **Verify.** Run the same SQL again. Expect: nothing `FAIL`, nothing `not applied yet`, "functions" = `7 of 7 present`, "older functions translate" = `translating`, "pack draws recorded" equal to the packs consumed before.
6. **Deploy** the build that contains this change. It may go before or after step 4; before 060 it is refused on `/batches` (fails closed) and the session view still loads, so apply 060 first for no interruption.
7. **Roll back the application** at any time: the previous build keeps working on the migrated database (verified). There is no database rollback and none is needed.

## Verified

- `lib/v1/gift/migration-060.test.ts` (PGlite, real PostgreSQL): live-shaped data before the migration is preserved byte for byte; partial batches, replay, free-then-pack, splits across packs, all-or-nothing, the caps, deletion, the shared pack balance with generations, permissions, re-run.
- A throwaway multi-connection PostgreSQL 18 run: 24 concurrent requests on one photograph give exactly 12 free; 8 concurrent requests against one pack give exactly 3; a batch and a generation racing for the last pack preview give one winner; 10 identical concurrent requests give one batch.
- `lib/v1/gift/migration-060-compat.test.ts` (PGlite, 7 tests): the same old-build session on a 059 database and a 060 database gives identical answers line for line; old and new callers share one free allowance and one pack in both directions (free, pack, free-then-pack split, the product-first flow); 060 applied one section at a time with the old build acting between every pair of sections; one definition per function name and argument-name resolution; re-application and rollback; rows written the old way after the cut-over.
- A throwaway multi-connection PostgreSQL 18 run (`verify060-compat`): 4 old + 12 new callers racing for one photograph give exactly 12 previews, 6 times; 2 old + 6 new racing for one pack give exactly 6, 10 times; one key from 5 old and 5 new callers gives one batch; 060 applied as one transaction and section by section while 16 old-build workers ran, 12 cut-overs, 175,849 old-build calls, **zero errors**, every batch adding up, no grant lost.
- `lib/v1/gift/store-060-rpc.test.ts`: the new build speaks only the new names and preview caps; without 060 it fails closed and does not fall back to the batch-shaped function.
- `lib/v1/gift`: all tests pass.
