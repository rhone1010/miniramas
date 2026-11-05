# Admin Phase 2, increment 1: Live Activity and AI Operations (2026-11-05)

Branch `cc/admin-phase2`, from the Production source (`e0f042dc`). Not deployed. Migration 064 is written, **not applied**.

## What it adds
- **Marketing tab, top:** Live activity: visitors, sessions, page views (kept apart from visitors), registrations, returning visitors, active now, last 24 h, by day (Pacific), pages, devices, countries. Paid commerce (reached checkout, purchasers) is a separate group.
- **Engine tab, top:** AI operations: effects requested by Series, Portraits render pipeline (pass/fail/errored/turned away/stuck, median and slowest-5% latency, attempts), Gift Shop generation and preview packs (free/beta vs paid, outcomes, timing), application errors by area.
- Existing tabs and their content are unchanged beneath the new sections. No new navigation, no new API endpoint (the data loads in the existing server page after `isAdmin()`).
- Migration `064_admin_operations.sql`: two read-only functions, `panel_activity(days)` and `panel_ai_ops(days)`. No table, column, index, trigger or data change. Aggregates only: no email, owner key, IP, user id or anon id leaves the database. `service_role` only.
- Until 064 is applied the two sections say "not installed yet"; every other tab works as before. Deploying the code first is safe.

## Recorded vs estimated
- Recorded: every count and timing.
- Estimate: `qa_log.cost_cents` (priced by the generator from fixed per-call rates, not a provider invoice) and the Gift cost (attempts x NB2 rate; a lower bound because scoring calls are not recorded). Both are tagged "Estimate" on screen. A test fails if the rates drift from the generator.

## Verification done
- 24 new tests + all existing: 177 Admin tests pass; `tsc` clean for Admin files.
- The real 064 SQL was executed in an in-memory Postgres (PGlite) against synthetic rows with known answers: visitor, session, page-view, returning, registration counts; the 7-day window boundary; stuck-job detection; median/p95; non-numeric timing JSON; grants (anon and authenticated denied, service_role allowed); and the empty database.
- NOT done: nothing was run against the real database (no credentials used; the app was not deployed). `docs/GOVERNANCE/admin-phase2-verify.sql` lets you check the real data sources read-only today.

## Missing data sources (found by reading the code)
1. **No tracker on the homepage, gallery, community pages or the Gift Shop wizard.** Only 14 creation pages load `track.js`. Visits to the rest are invisible. Fix needs a script tag on customer pages (customer-facing; not done).
2. **`craft_succeeded` / `craft_failed` are never written.** Migration 007 defines them; the app only writes `craft_started`.
3. **Only Portraits writes `qa_log`.** Pets and Groups have no render record, so no latency, outcome or cost for them beyond pieces saved and incidents.
4. **No model name is recorded per request**, no count of GPT-image refinements, no scoring-call counts. Cost is by call type.
5. **The closed event list has no Gift Shop, effect-view or Curator-view events.** Gift journey (starts, product choice, saves, resumes, abandonment) must come from `gift_sessions`/`gift_generations` (increment 3); effect views cannot be measured without new tracking.
6. Beta vs paid: Free Beta Mode is not in Production, so "free" is the Gift free allowance (`kind = 'free'`) today.

## Next increments
2 Effects (craft_events by preset, pieces by preset, Gift by effect_id, effect_add/remove events). 3 Gift Shop journey from gift_sessions. 4 Health (error_log, failed jobs, stuck work, actionable incidents).
