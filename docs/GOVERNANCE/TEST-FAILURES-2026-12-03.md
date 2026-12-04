# Existing test failures, 3 December 2026

Run: `npx vitest run` on commit 51409687. 3,114 tests: 2,873 pass, 239 fail, 2 skipped.
The same 239 fail on the previous preview build (4989363d), so none was introduced by the December 3 work.

## The 210 in lib/store and app

| Group | Tests | What they exercise | Customer impact on the new desktop |
|---|---|---|---|
| Retired pages and journeys | 179 | `discovery-consolidated-draft.html`, `pets.html`, `portraits.html`, `groups.html`: Review step, tier removal, Curator, bundle checkout, old resume and piece detail | None. The preview serves the `*-simplified` pages. Production still serves the old pages, so these describe that build. |
| Foyer free reveal | 20 | `foyer-reveal` 12, `foyer-preview-bypass` 6, `pets-foyer` 2. The reveal route fails in the test double (`sb.from is not a function`). | The new desktop pages do not call `/api/v1/foyer/reveal`. Guest photo intake is a different route and answered 200 on the preview on 3 December. |
| Needs local settings | 2 | `beta-portfolio-worker`: pass when `CRON_SECRET` and `APP_URL` are set and `FREE_BETA_MODE` is unset. | None. |
| Outdated expectations on routes in use | 9 | see below | Needs updating; one is a deployment gate. |

Outdated expectations on routes in use:

- `collection-unlock-redemption` (2): expects the retired function `redeem_collection_unlock`; the download route calls `redeem_collection_unlock_v2` (migration 040).
- `app/api/v1/account/route.test.ts` (1): the test double has no `.range`, which the route now uses to page the ledger.
- `discovery-internal-auth` (1): the portfolio render request carries one more field than the test lists.
- `preview-magic-link` (1): the invite route's email request differs from the expected one.
- `wallpapers-pets-compat` (1): locked fingerprint of a retired catalog input.
- `deployment-contract` (3): compares this branch with `main`. It reports webhook handlers (`lib/v1/print/webhook-handler` and others) that `main` does not have. Review before any Production release.

`entitlements.test.ts` and `curated-bench.test.ts` fail as suites (no local database; retired page) and add no test count.

## The other 29, outside lib/store and app

| Tests | File | Note |
|---|---|---|
| 8 | `lib/v1/groups/groups-shapes.test.ts` | Expects 7 to 9 people to be refused Portrait and Square (commit 1f9b8d3d). The code since 628262e0 allows them. **Owner to confirm which rule is intended.** |
| 7 + 1 + 1 | `groups-shapes-ui`, two `toys-silo` files | Read the retired `groups.html` / `portraits.html`. |
| 6 | `lib/beta-generation.next.test.ts` | Pass when `APP_URL` is set and `FREE_BETA_MODE` is unset. |
| 3 | `gift/generations`, `gift/generation-journey`, `gift/restore` | Gift Shop photo journey: artwork reuse identity and the re-upload limit answer. **Not yet diagnosed.** |
| 1 | `gift/four-product-visuals` | Mug review picture size differs from the expected 1264 px. Not yet diagnosed. |
| 1 | `lib/beta-presentation` | Gift Shop notice wording changed. |
| 1 | `lib/admin/migration-review` | The list of admin migrations has one more entry. |

The files under `tools/` reported as "No test suite found" are node scripts, not vitest suites.

## Follow-up, 3 December (after the owner's decisions)

Whole suite: 3,123 tests, 2,897 pass, 224 fail, 2 skipped. No failure is new; 15 of those above are resolved.

| Resolved | Finding |
|---|---|
| `groups-shapes` (8) | The 6-person limit (1f9b8d3d, 4 October, no reason recorded) was reversed in 628262e0 (8 October), which added `groups-recovery-shapes.test.ts`. The older test was left behind. The generator has layouts up to 9 people (3x3 grid) and no shape limitation; the picture quality of 7-9 people in Portrait or Square was not judged by new renders. All shapes retained; test corrected. |
| `gift/generations`, `gift/generation-journey` (2) | 8e3e039c (six versions per product) made pictures per product in photo sessions; Collection artwork is still shared across sizes. Consequence: moving the same effect to another product of the same shape uses another generation of the allowance. Tests corrected to the code. |
| `gift/restore` (1) | bf941a5d raised the per-photograph upload limit from 5 to 20 a day. Test corrected. |
| `gift/four-product-visuals` (1) | 28be1b14 moved the mug preview to the approved upright renderer (2048 x 2048). Test corrected. |
| `deployment-contract` (3) | The check read a `main` branch that this repository does not have. Production is deployed from `release/production` (07591fdf; sampled files on litenco.com match it byte for byte). Compared with that branch all 7 checks pass; the webhook route, renderer and render poll are identical to this branch. The check now reads `release/production` (override: `PRODUCTION_REF`). It checks that modules exist, not that they behave the same: `lib/store/portfolio-checkout.ts` differs (the $1.99 single price). |
