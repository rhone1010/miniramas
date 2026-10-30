# Gift migrations 059, 060, 061: dependencies, order, validation (nothing applied)

Do not apply any of these without approval. Each script's preflight is READ-ONLY (Supabase SQL Editor) and prints `FAIL` rows if a dependency is missing.

## Dependencies (verified against the files and in real Postgres via PGlite)

| migration | requires | adds |
|---|---|---|
| 059 `gift_generation_ledger` | 047 to 058 (050 for `gift_free_grants`, 057 for the widened batch checks) | `gift_generations`, `gift_sessions.flow`, `gift_preview_packs.units`, the generation functions, six free per session |
| 060 `gift_selected_effects` | 047 to 059 | previews-counted allowance (`gift_pack_draws`, `gift_pack_remaining`, `gift_reserve_previews`, ...), a new `gift_reserve_generation` body; keeps 050's two batch functions as translators |
| 061 `gift_generation_versions` | 059 AND 060 | the same `gift_reserve_generation` signature with the three-version rule (including the replay of a failed key) |

`053_render_recovery` is independent of all of these; there is no 054. 061's body is 060's, so it **refuses to install** (`061 requires 059 ...` / `061 requires 060 ...`, nothing changed) on a database that lacks either. Tested: no 059, 059 without 060 (function left byte-identical), the whole chain 046 to 061 in order, 061 twice.

## Order

1. Run `docs/GOVERNANCE/gift-059-preflight-and-verify.sql`; apply `059` if its objects are absent; run it again (no FAIL).
2. Run `gift-060-preflight-and-verify.sql`; apply `060`; run it again. (060 must be applied before the code that calls `gift_reserve_previews` is deployed.)
3. Deploy the code of `cc/gift-mug-variations` to Preview (not done here). It works on 059 + 060: the version limit is then enforced by the service, and the database adds the guarantee in step 4.
4. Run `gift-061-preflight-and-verify.sql` (expected: `version rule ... not applied yet`, `sessions that already hold MORE than three ...` = a count, no FAIL); apply `061`; run it again (expected: `installed`, `ok`, the three "unchanged" counts equal to before).
5. Smoke on Preview with a test session: generate, make two variations, confirm the fourth answers `409 version_limit`; replay a failed key at three versions: `409`, row stays failed.

061 may also be applied BEFORE step 3: its signature is unchanged, so the previous build keeps working; it would see a fourth request as a generic error (it does not know `version_limit`), which is why 061 is listed after the code.

## What each state of the database does to the new code

| database | behaviour |
|---|---|
| no 059 | product-first flow unavailable (`generations_unavailable`), as before |
| 059 only | generation, mug panorama and add-to-cart work; legacy six-preview batches fail closed (they need 060); versions limited by the service only |
| 059 + 060 | as above, legacy batches work; versions limited by the service only (two simultaneous requests could each pass) |
| 059 + 060 + 061 | the limit also holds in the database under the session lock; no request sequence can exceed three non-failed versions of a picture shape |

## Validation after 061 (read-only)

`gift-061-preflight-and-verify.sql` checks: both dependencies, exactly one `gift_reserve_generation` with the expected signature and result, the rule installed (and guarding the failed-key replay), `anon` and `authenticated` cannot execute it and `service_role` can, and that the generation, free-grant and pack counts are unchanged. Sessions that already hold more than three versions are counted and left as they are.

## Rollback

061 changes one function and no data. To undo it, re-run `060_gift_selected_effects.sql`'s `create or replace function public.gift_reserve_generation(...)` statement (the 060 body); the grants are unchanged. Nothing else needs reverting.
