# Admin Phase 2: Visitor journey intelligence (2026-11-05)

> **Updated:** the three open decisions below (tracker on the homepage, gallery, community and Gift wizard; `session_start` once per session; generation quality) and the migration review are done: see `ADMIN-PHASE2-JOURNEYS-COMPLETE-2026-11-05.md`. Where the two differ, that one is current.

Branch `cc/admin-journeys`, from `cc/admin-phase2` (Production source `e0f042dc`: Admin Phase 1 + Google sign-in, plus Phase 2 increment 1). Nothing is deployed. Migration 065 is written and **not applied**.

## What was built (one feature)

**Marketing tab, below Live activity: "Visitor journeys".**
- A Sankey-style flow of how visitors enter and move: up to 5 steps (starts at 3, "Show next step" expands). Band width and colour intensity = sessions on that route. A hatched part of each bar is the share that **left at that step**; in the last visible column a gold bar means "carried on past the steps shown". Every step shows its share of all sessions, sessions, visitors and page views (tooltip) and how many left.
- A **Path list** view: the same journeys as an expandable tree (the default on phone-width screens). Each row shows share of all, share of its parent, and how many left there.
- **Filters:** date range (24 h, 7/30/90 days, 12 months), device, Series, traffic source (first touch).
- **Select a step, a route, a path, a "most common journey" row or an entry row** and the whole behavioural table beneath re-computes for just that journey.
- **Behavioural table** (directly beneath): where they go next (step-to-step conversion and drop-off from the selected point), milestones reached, what people did (photo upload, Curator, generation started/finished/failed, checkout, purchase), effects chosen, entry pages x sources, most common journeys, mobile vs desktop, new vs returning, Gift Shop (its own records), and a "what has been recorded, and since when" table.
- Visitors (browsers, once), sessions (visits) and page views (loads) are separate numbers everywhere, each defined on screen.

**Data collection** (additive; see the coverage report): event ids, sequence numbers and browser timestamps for ordering and de-duplication; and capture of real actions from the app's own API calls.

**Migration `065_admin_journeys.sql`:** five read-only functions, no table/column/index/trigger/data change; service_role only; aggregates only.

**API:** `GET /api/admin/journeys` (new). Admin session is checked first, before the query string is read; strict parameter whitelist; all values reach SQL as bound parameters.

## Event coverage report

What I found by reading the code (not assumed):

| Finding | Consequence |
|---|---|
| **No page emits any meaningful event.** Names such as `series_view`, `upload_start`, `effect_add`, `craft_start`, `checkout_open` are on the allowlist, but nothing in the repo (or its history) ever calls `track()` for them. Only `session_start` and `page_view` are sent. | Before this change the recorded data cannot describe what visitors DO, only which of 14 pages they loaded. The existing Marketing "Series opened / Print Shop opened" cards have always read 0. |
| **The tracker only runs after the visitor accepts analytics cookies.** | Every number is "consenting visitors only". Stated on screen. |
| **`session_start` fires on every page load**, not once per session. | The existing Marketing "Visits" figure counts page loads. Journeys use `session_id` (30 min idle) for sessions instead and never `session_start`. The old card is untouched; flagged for a decision. |
| **Only 14 creation pages load the tracker.** Not the homepage, gallery, community pages or the **Gift Shop wizard** (no consent banner either). | Their visits are invisible to journeys. Gift Shop is reported from its own server records instead. |
| The ingest route **dropped the browser's `ts`** and stored no event id. | Order inside a batch relied on row id; a retried batch stored duplicates. Fixed (below). |
| `craft_succeeded` / `craft_failed` (migration 007) are never written. | Not used. |

What this change records, and from where:

| Journey step | Event | Captured from | Only where / when |
|---|---|---|---|
| Page | `page_view` | existing | the 14 tracked pages, consenting visitors, since tracking began |
| Photo uploaded | `upload_start`, `upload_complete` | `POST /api/v1/{portraits,pets,groups}/analyze`, by HTTP status | tracker pages, from deploy |
| Curator | `suggestions_shown` | `POST /api/v1/portraits/curate-effects`, `curate-upper-body` (2xx) | Portraits only; from deploy |
| Generation started + effect ids | `craft_start` | `POST /api/v1/credits/gate` (2xx). The only request body read is that small JSON: **series, effect ids, count** | from deploy |
| Generation finished / failed | `craft_complete` / `craft_fail` | `POST /api/v1/{portraits,pets,groups}/generate`, **HTTP status only** (a 2xx is "finished"; this is the request result, not the quality verdict) | from deploy |
| Checkout | `checkout_open`, `print_checkout_open` | `POST /api/v1/checkout`, `/baskets`, `/credits/purchase`, `/print/checkout` (2xx) | from deploy |
| Purchase | `purchase_complete` | **not captured** (the paid return page is not a tracked call) | shows "not recorded" |
| Gift Shop starts, previews, accepted, ordered, saved, abandoned | none (server records) | `gift_sessions`, `gift_generations`, `gift_previews` | not tied to a visitor; "resumes" are **not recorded** (a last-activity proxy is shown, labelled) |
| Effect views | none | cannot be observed without editing the pages | not recorded |

**Periods before tracking:** nothing is back-filled. Each milestone is labelled "never recorded" (shown as "not recorded", never 0), "recording began <date> inside this range" (earlier days unavailable, not zero), or "recorded throughout". A banner says when tracking began if that falls inside the range.

## Privacy
- The action capture never reads a photograph, a prompt, a response body, or any request body other than the credit gate's. It never clones or alters a call; the original `fetch` runs first, unchanged, and its own promise is returned. Failures are silent. Off switch: `window.LITEN_ACTION_CAPTURE = false`.
- The server keeps only whitelisted fields for action events (series, up to 12 effect ids matching `[A-Za-z0-9_.:-]{1,64}`, a count, an HTTP status); everything else is dropped. Keys starting with `_` are reserved and stripped from client props.
- Reports return counts only. A test proves no email-like text, UUID or identifier column appears in any API response, any rendered page, or the migration.
- The same consent gate governs everything. Retention is unchanged (this adds no stored data beyond three small reserved keys on events that are already stored).
- Source is first-touch (UTM or referrer host), as already captured.

## Verification done
- **SQL** executed in an in-memory Postgres (PGlite) over a synthetic scenario with hand-derived answers: ordering from browser time/sequence when arrival order differs, retried duplicate counted once, reload merged into one step while still a page view, returning visitors, bounces, exits and continues, depth, every filter, node/path selection, Gift records, grants (anon and authenticated denied), empty database, and no identifier in any output. The real output was saved as the UI test fixture.
- **Tests:** 83 new (260 Admin tests pass) (tracker run in an isolated fake browser; ingest validation; layout geometry; statistics; parameter parsing; the API route incl. 401-before-anything, bound parameters, not_installed/error; the component mounted in jsdom with real clicks on nodes/links/rows/filters/levels/list/mobile/failure states; markup injection; migration shape). I broke three behaviours on purpose and confirmed the tests fail.
- **Layout:** rendered with the panel's own CSS in Edge at 1280 px and in a true 390 px viewport; found and fixed an orphaned panel, adjacent number columns running together ("1" + "33.3%" read as 133.3%) and label contrast on the highlighted band. On a phone the flow scrolls sideways inside its panel and the list view is the default.
- **Not done:** nothing ran against the real database (no credentials; nothing deployed), and no real visitor has produced the new events yet: they begin only after deploy.

## Deployment and verification (needs your approval; none done)
1. **Apply `065_admin_journeys.sql`** in the SQL Editor (read-only functions; safe before or after deploy; until applied the section says "not installed yet"). Optionally apply `064` too (Live activity / AI operations).
2. Run `docs/GOVERNANCE/admin-journeys-verify.sql` part A (works today) and part B (after 065).
3. **Deploy** the branch. The tracker (static JS) and the ingest route change immediately for everyone with analytics consent. Rollback of capture alone: ship `window.LITEN_ACTION_CAPTURE = false` (one line), or redeploy the previous deployment.
4. Verify on the live site, with analytics cookies accepted, on a creation page: open DevTools, Network, filter `events`: expect POSTs whose events carry `eid`, `seq`, `ts`; upload a photo, use the Curator, start a generation: expect `upload_complete`, `suggestions_shown`, `craft_start`, `craft_complete`/`craft_fail`. Confirm nothing in the payload except series, effect ids, count, status.
5. In Admin, Marketing tab: the section shows data after a few minutes of traffic; milestones that have never been recorded say "not recorded".

## Decisions for you
1. **Add the consent banner + tracker to the homepage, gallery, community pages and the Gift Shop wizard?** That is what would make their visits and the Gift journey (starts, product choice, resumes) visible, but it shows a cookie banner on pages that have none: a customer-facing and legal decision. Not done.
2. **`session_start` on every page load** inflates the existing Marketing "Visits". A one-line tracker change would make it once per session. Not done (it changes an existing number).
3. **Generation quality verdict** (`craft_complete` is the HTTP result): a true outcome needs the generate routes to report it, which touches generation code. Not done.
