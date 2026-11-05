# Admin Phase 2: complete visitor journey analytics (2026-11-05)

Branch `cc/admin-journeys`, on top of `4bd17a10` (the approved journey explorer). Builds on the Production source `e0f042dc` (Admin Phase 1, Google sign-in, secure sessions). **Nothing is deployed, no migration is applied, no Production setting is changed.**

This document supersedes the "Decisions for you" and the coverage gaps in `ADMIN-PHASE2-JOURNEYS-2026-11-05.md`; the four additions it asked for are done.

## 1. What was added

### 1.1 Complete page coverage
`<script src="/track.js" defer></script>` (the EXISTING consent-gated loader, one line) was added to `homepage.next.html`, `gallery.html`, `community.html` and `gift-wizard.next.html`.
- The homepage and the Gift wizard already loaded the shared masthead, which already loads the consent banner; they only lacked the tracker. **No second consent system exists and none was added**: the consent script refuses to load twice.
- Gallery and community had no banner. `track.js` brings the existing one (same dialog, same preferences, same footer link). Verified in a real browser at desktop and 390 px.
- Consent rules are untouched: nothing is captured or wrapped before consent, "Reject Optional" and the browser privacy signal (Global Privacy Control) keep analytics off even over a stored accept, and withdrawal stops everything. Withdrawal now also clears the two new per-session keys (`liten_seq`, `liten_gift`).
- The Gift wizard's security policy (`script-src 'self'`, `connect-src 'self'`) already allows the tracker and its endpoint.

Gift Shop events, observed from the wizard's own API calls (paths only; the only body fields read are effect ids from two small JSON bodies): `gift_start`, `gift_resume`, `gift_effect`, `gift_preview`, `gift_generate`, `gift_accept`, `gift_cart`, `gift_checkout`. A **resume** = an existing gift restored in a browser session that had not started one (reported once per session; for the "latest gift" restore, one boolean is read from a clone of the small answer; nothing from it is kept).

### 1.2 Session counting, one definition
- `session_start` now fires **once per real session** (30 minutes idle ends one; a new tab starts one), not on every page load. Page loads are `page_view`.
- **Definitions, identical everywhere** (printed on the Journeys page): *Visitor* = one distinct `anon_id`. *Session / visit* = one distinct `session_id`. *Page view* = one `page_view` event.
- No report counts `session_start` any more. The existing Marketing "Visits" is corrected by migration **066** to count distinct sessions, the same as Activity (064) and Journeys (065). Because `session_id` exists on every historical row, the corrected figure is exact for old and new data and **nothing historical is rewritten, deleted or invented** (proved: event row count unchanged by all three migrations; original 017 reported 11 visits for events that are 9 sessions; after 066 Marketing, Activity and Journeys all report 9 sessions and 9 visitors).
- The Marketing "Visits" card now reads "sessions · N distinct visitors".

### 1.3 Generation: request / generation / quality are different things
Reuses the quality results the pipelines already compute; **no model call and no change to any response body or status**. The generate routes (Portraits, Pets, Groups) add two response headers on a 2xx answer: `X-Liten-Generation: completed|incomplete` and `X-Liten-Quality: passed|failed|unavailable`. The tracker reads those headers only (never the body).

| Outcome | How it is known |
|---|---|
| Request succeeded | HTTP 2xx (`craft_complete`); a failed request is `craft_fail` |
| Generation completed | an image was produced (`craft_quality`, generation = completed). A 200 with no image reads *incomplete* |
| Quality passed / failed | the pipeline's own flag, same precedence the Gift Shop already uses: `passed`, else `final_pass`, else the last attempt's `passed`; for Portraits, its existing render-strictness verdict wins when QA ran |
| Quality unavailable | completed, but no verdict exists (QA off, skipped, or none recorded) |

Portraits' route says a failed verdict is "logged only: the render still ships"; that is unchanged and the Admin shows it as *completed, quality failed*. The Gift pipeline's own recorded quality of ready results (`passed` / `below_bar` / `unscored`) is shown separately from its server records.

### 1.4 Explorer changes
Step labels: "Request succeeded / failed", "Generation not completed", "Quality passed / failed / unavailable", eight Gift steps. Milestones: Request succeeded, Generation completed, Quality passed. A **Definitions** panel. The recorded-since table is one row per event. Everything not recorded still reads "not recorded", never 0.

## 2. Event coverage report (current)

| Step | Event | Where it is captured | Needs |
|---|---|---|---|
| Page | `page_view` | the 14 creation pages **plus homepage, gallery, community, Gift wizard** | analytics consent |
| Session | `session_start` | once per session | analytics consent |
| Photo uploaded | `upload_start/complete` | `/api/v1/{portraits,pets,groups}/analyze`, HTTP status | consent, tracker pages |
| Curator | `suggestions_shown` | Portraits curate-effects | same |
| Generation started + effects | `craft_start` | `/api/v1/credits/gate` (series, effect ids, count only) | same |
| Request result | `craft_complete` / `craft_fail` | generate routes, HTTP status | same |
| Generation + quality | `craft_quality` | generate routes, two response headers | same; needs the route change deployed |
| Checkout | `checkout_open`, `print_checkout_open` | checkout APIs | same |
| Gift Shop (8 steps) | `gift_*` | wizard API calls | same |
| Purchase | `purchase_complete` | **not captured** (paid return page is not a tracked call) | shows "not recorded" |
| Effect views | none | cannot be observed without editing the pages | not recorded |
| Gift resumes (whole-gift records) | none | the "came back 30+ min" row is a labelled proxy | proxy |

Nothing before tracking began is estimated; each milestone says "never recorded", "recording began <date>" or "recorded throughout".

## 3. Migration review (065, plus the new 064 / 066 context). All three stay unapplied.

**Schema changes: none.** Three files, five+ functions, no table, column, index, trigger, view, type, policy or data change (enforced by a test over the SQL text).

| Migration | Creates / replaces | Purpose |
|---|---|---|
| 064 | `panel_activity(int)`, `panel_ai_ops(int)` | Live activity, AI operations |
| 065 | `journey_step(text,text,jsonb)`, `journey_series(text)`, `journey_sessions(int)` (internal), `panel_journey(int,text,text,text,int)`, `panel_journey_table(int,text,text,text,jsonb)` | journey explorer |
| 066 | `panel_marketing(int)` (**replaces 017's, same signature and return type**) | "Visits" = sessions |

**Permissions.** Every function: `revoke all ... from public, anon, authenticated; grant execute ... to service_role`, restated exactly as 054. The internal helper carries `session_id`/`anon_id`; only `service_role` can call it and no panel function returns its rows. The app reads through the Admin server only. `create or replace` of `panel_marketing` keeps its owner and ACL; the grants are restated (idempotent). Tested against the real 054 model.

**Dependencies (verified against the repo's real migrations, by test).** Reads only: `events` (015), `qa_log`, `craft_events` (007), `collection_pieces`, `error_log`, `gift_sessions` (047 + later `order_id`), `gift_generations`, `gift_previews`. Every column is checked to exist. 015 already indexes `events(anon_id, created_at)`, which the returning-visitor lookup uses.

**Collisions.** No earlier migration defines any function these create, except `panel_marketing` (017), intentionally replaced. Numbering is contiguous (063, then 064, 065, 066; nothing else numbered 064+).

**Compatibility with the shared Production database.** Functions live in `public`, read-only, one transaction each. Postgres features used (array slices, `percentile_cont`, `jsonb_object_agg`, lateral joins, PL/pgSQL `#variable_conflict`, `set plan_cache_mode`) are all available on Supabase's Postgres 15+. Preview and Production share the database, so applying them affects both; they change no existing behaviour except 066's corrected Visits figure.

**Performance: a defect found and fixed before delivery.** The first design took 166 s (7 days) and 308 s (30 days) on 300,000 synthetic events, and 108 s with two filters. Cause, measured: SQL-language functions are planned without their argument values, so the planner could not see how small the date window is and chose join strategies that scale quadratically; the filters then made it worse. Fix: the reports are PL/pgSQL with `set plan_cache_mode = force_custom_plan`; the tree is built in one pass with no self-join; sessions are built once and filtered on a materialized copy. Final timings at 300,000 events / 40,000 sessions in a single-threaded WASM Postgres (native Postgres is considerably faster): journey tree 2.5 s (7 days) / 7.2 s (30 days); behaviour table 7.0 s; with a selected node 5.2 s; with device + source filters 5.3 s; activity 2.9 s; marketing 1.6 s; scaling is now linear (30k / 60k / 120k events: 0.6 / 1.4 / 2.9 s). Your real volume is not known: run section B of the verify SQL and `explain analyze` before relying on 365-day ranges, and check the Supabase statement timeout for `service_role`.

## 4. Verification

- **Tests:** all Admin tests pass (see the report); 100+ new in this round: tracker in an isolated fake browser (session semantics across page loads, idle expiry, new tab; quality headers; Gift capture and resume; consent), ingest whitelisting, the three generate routes (response bodies and statuses unchanged, headers added), UI on the real SQL output, definitions/labels contract, and an automated migration review. I broke seven behaviours on purpose and confirmed the tests fail.
- **SQL:** executed in an in-memory Postgres over synthetic scenarios with hand-derived answers, including the real 017 -> 066 transition and cross-report agreement.
- **Real browser (Edge, DevTools protocol) on the four real pages at 1280 px and 390 px, 106 checks, 0 failures:** first visit shows the banner and sends nothing; the tracker has not started and no keys are written before consent; Reject Optional sends nothing even after reload; a stored accept plus the browser privacy signal sends nothing; after accepting, one visitor and one session across four page loads with exactly one `session_start`, increasing sequence numbers and unique event ids; Gift start/effect and generation request/quality are recorded from real in-page calls; the page's own `fetch` still returns its real response and headers; withdrawing through the real Cookie Preferences dialog clears the keys and discards events queued but unsent; no horizontal overflow on any page; layout impact of the loader: gallery +69 px (footer) on desktop, +211 px on phone; homepage the same; community and Gift wizard +0.
- **Not verified:** nothing ran against the real database or the live site; the three generate routes' real model paths (their verdict wiring is tested with the generators mocked); no real visitor has produced the new events yet.

## 5. Exact deployment sequence (needs your approval; none of it was done)

**Preconditions.** Production must still be the baseline this was built on. Check: newest Production deployment's source tree is `e0f042dc` + the launch-email files (compare its file list to the baseline; zero differences). If it differs, stop and re-baseline.

1. **Migrations (SQL Editor), in order, one at a time:** 064, 065, 066. Each is a single transaction and independent; safe before the code deploy (the new sections say "not installed yet" until applied). After each, run the matching part B of `docs/GOVERNANCE/admin-journeys-verify.sql` (the functions return, the grants show anon/authenticated false and service_role true). Run `explain analyze` on `panel_journey(30, null, null, null, 5)` and confirm the time is acceptable.
2. **Build the deploy tree.** From `E:/Dev/_recovery-staging/admin-journeys`, copy the untracked live files that are not in git: `public/email/launch-2026/*` from `E:/Dev/_recovery-staging/admin-google/public/email/launch-2026/` into the same path. **Without this the deploy deletes the launch email assets that are live now.**
3. **Deploy** (`vercel deploy --prod` from that folder; the project is already linked with `.vercel` copied from `admin-integration`). No environment variable changes.
4. **Verify the deployed source:** compare the new deployment's file list to the baseline: differences must be exactly the files in this branch.
5. **Verify live, with analytics cookies accepted, in a real browser:** (a) each of the four pages shows the existing banner on first visit and no request to `/api/v1/events` before you accept; (b) after Accept, DevTools Network shows `events` POSTs with `eid`, `seq`, `ts`, one `session_start` then `page_view`s as you navigate; (c) on a creation page start a generation: `craft_start`, `craft_complete`, `craft_quality` (check the generate response has `X-Liten-Generation` and `X-Liten-Quality`); (d) in the Gift wizard: `gift_start`, `gift_effect`...; (e) Reject Optional and the privacy signal send nothing; (f) Admin > Marketing > Visitor journeys loads, shows the definitions panel, and the Marketing "Visits" card says "sessions".
6. **Watch** the Vercel error rate and the function logs for the three generate routes for the first hour.

## 6. Rollback

- **Code, fast:** redeploy the previous Production deployment (currently `miniramas-gfbflaf2z`/`cmiullh04`, source `e0f042dc`). Capture alone can be switched off with `window.LITEN_ACTION_CAPTURE = false`.
- **Migrations:** 064 and 065 only add functions, so removing them is harmless and the UI falls back to "not installed yet":
  ```sql
  drop function if exists public.panel_journey_table(int, text, text, text, jsonb), public.panel_journey(int, text, text, text, int),
    public.journey_sessions(int), public.journey_series(text), public.journey_step(text, text, jsonb),
    public.panel_ai_ops(int), public.panel_activity(int);
  ```
  066 restores 017's definition by re-running that function from `017_panel_functions.sql` (the Visits figure then returns to counting `session_start` events).
- **Data:** nothing to roll back; no stored data was changed. Events already recorded with `_eid`/`_seq`/`_t` keys are ordinary event rows.

## 7. Things to know / decisions already made for you
- Gallery and community will newly show the cookie banner and footer on first visit. This is the existing design and existing preferences; it is the only visible change on the four pages.
- The new generate-route headers are on every successful generation response. They carry two fixed words and no content.
- Free Beta Mode is on the Codex line, not in Production or this branch. This branch shares **no file** with that line since the Production baseline (checked), so it merges cleanly beside it.
- Deploying from a Codex branch will remove the Admin, Google and journey work (it does not contain them); keep deploys on this branch until the lines are merged.
