# Admin visual and operational cleanup (2026-11-06)

Presentation, organisation and usability. No change to authentication, payment, generation, fulfilment, moderation, prompts, models, cost
calculations or the customer storefront. No AI Solver. No new environment variable. One new **read-only** database function (068), which is
optional: without it Admin falls back to a clearly labelled limited view.

## What changed

| Area | Change |
|---|---|
| Design system | One tokenised stylesheet (`app/admin/admin-styles.ts`), warm neutrals, charcoal, restrained oxblood, subtle gold. No textures, no italic-serif headings. Crisp cards, hairline tables, consistent pills, banners, buttons and charts. Old token names stay as aliases so Visitor journeys, Live activity, AI operations and Print artwork keep working. |
| Light / Dark / System | Switcher in the header (`app/admin/theme-switcher.tsx`). Stored in `localStorage` (`liten.admin.theme`), applied as `data-theme` on `<html>`; System removes the attribute so the stylesheet follows `prefers-color-scheme`. A tiny inline script applies a saved choice before first paint (no flash). The login page honours it. Contrast of every text, status and chart pair is **measured** in both themes (`admin-theme.test.ts`). |
| Needs attention | First thing on Overview, with a persistent count in the header and on the Overview tab. Critical / Warning / Informational. Each item shows customer, order / purchase / generation, when it began, how long it has been unresolved, current status, payment evidence, the facts it rests on, and a link to the existing Admin view. Critical items start expanded; the page is not flooded red. |
| Launch AI Solver | A disabled, `aria-disabled` placeholder in each incident. No handler, no network call, no model call. Tests prove it. |
| Overview | Needs attention, then business metrics, then **AI creation** (requests, pieces saved, Gift Shop generations, Portraits outcomes), then visitors and conversion. "Crafts" is gone. The unused-credits warning moved to Customers (it is a balance, not a problem). Funnel steps never recorded show "Not tracked yet", not 0; percentages appear only from 30 sessions. |
| Engine | Scope stated (the Portraits render log is the only Series with pass/fail and cost per render). Outcomes as a stacked bar with every count in a legend. Metric definitions. Same figures. |
| Marketing | Same data and interactive journey explorer, restyled. Source conversion rate shown only from 20 visits. |
| Customers | Search, filters (everyone, crafted-never-bought, repeat buyers, with an open issue), expandable customer detail, issue badge. Credits held moved here. |
| Health | Plain state banner (affected / warnings / normal), link back to Needs attention, incidents capped to 5 with "Show all". |
| Controls | Operational controls separated from read-only information; enabled state shown as a pill; save feedback is inline text instead of `alert()`. Same endpoints, validation and permissions. |
| Fulfilment | Only the shared styling. Rows carry an id so alert links can focus them. The note no longer asserts "the customer has been charged" from status alone. |

## How incidents are decided (`lib/admin/attention.ts`, pure and tested)

Payment is **never inferred from order status**. An order is "paid and failed" only when `paid_at` AND a payment reference are recorded
(the database returns these as booleans; no identifier leaves it). Otherwise the incident is shown with **payment not verified** and is
never Critical.

| Source (all read-only, migration 068) | Condition | Severity |
|---|---|---|
| Print order, status `error` | payment confirmed, not placed with provider | Critical |
| | payment confirmed, provider reported failure | Critical |
| | payment not confirmed | Warning, "payment not verified" |
| Paid, not placed | under 20 min | not shown (normal processing) |
| | 20 min to 2 h, or payment unconfirmed | Warning |
| | over 2 h with confirmed payment | Critical |
| Held for artwork review (`withheld`) | any | Warning; Critical after 48 h with confirmed payment |
| Awaiting artwork approval | under 7 days | Informational (the customer's step) |
| | 7 days or more | Warning |
| Placed or in production, not shipped | 10 days or more | Warning (never Critical) |
| Paid credit purchase | no `credit_ledger` row (reason `purchase`, ref = Stripe session) after 10 min | Critical (Warning if no charge reference) |
| Paid single or bundle purchase | no `entitlements` row after 10 min | Critical (Warning if no charge reference) |
| Paid or correction Gift generation | failed with no later ready result for that product and effect | Critical if a paid pack / order is on record, else Warning |
| | pending or generating over 15 min | Warning; Critical after 60 min with payment on record |
| Print artwork job (latest revision) on a paid order | failed or rejected | Critical with payment reference, else Warning (folded into the order's incident) |
| | in review, or no progress for 30 min | Warning |
| Logged system incident (`error_log`) | open fatal or error | Warning at most |
| | warn, or acknowledged | Informational |

Never alerts: unused credits, abandoned sessions, free-tier generations, routine rejections, expected processing time, delivered, shipped
or cancelled orders. One underlying problem is one incident (keyed by order, purchase, Gift product and effect, or logged incident).
There is **no date range**: an unresolved item stays until the record is repaired; items 30 days or older are grouped as long-standing.
Thresholds are constants in `THRESHOLDS`.

A source the database cannot read (a table or column that does not exist yet) is reported as **not checked**, never as clear. Without
migration 068 only orders in error (latest 40) and logged incidents are available, payment cannot be verified, and every item is a Warning.

## Deployment sequence

1. Deploy the build (no database change needed for it to work; Admin shows the limited view and says so).
2. Optional but recommended: apply `supabase/migrations/068_admin_attention.sql` in the Supabase SQL Editor (functions only, service_role only,
   re-runnable). Then run `select public.panel_attention();` and confirm `blocks` are all `ok` (any `unavailable` names the missing source).
3. Open Admin: Overview should show Needs attention with real counts.

**Rollback:** redeploy the previous deployment. The database side is `drop function if exists public.panel_attention();` (nothing depends on it
except this page, which then falls back to the limited view). Theme choice lives only in each browser.

## Known limitations of the data

* No dismissal or "resolved by" record exists. A genuinely unresolved historical record (including test purchases from before real traffic)
  appears until the record itself is repaired. A future acknowledgement feature would need a small table; it was out of scope.
* Customer-funded (credit) generations that fail cannot be tied to a payment from the existing tables, so they are not alerted.
  Gift Shop paid generations can.
* Print "slower than usual" uses a 10-day threshold because provider lead times vary; adjust `placedNoShipWarnDays`.
* The Fulfilment order table lists the latest 40 orders; an alert for an older order shows its details and says it is not in that list.
* Gift quality and some Gift figures read zero where Gift migrations 058 and 059 are not applied (067 makes this safe).

## Validation (2026-11-06, branch `cc/admin-ui-cleanup`)

| Check | Result |
|---|---|
| Admin test suite | 22 files, all passing; 128 new tests (alert rules, theme, overview, contrast) on top of the existing ones |
| Whole repository vs the previous commit | 49 files / 219 tests failing before and after, the **same files** (pre-existing: Gift wizard and store tests that cannot load on this baseline). 2,722 passing (was 2,594). No new failure. |
| Mutation checks | 8 of 9 deliberate breakages caught (payment inferred from status, no grace period, refunded packs alerting, no dedupe, AI Solver made live, theme not persisted, white-on-light status text); the ninth was an equivalent mutation |
| `tsc` | no errors in `app/admin`, `lib/admin`, `app/api/admin` |
| Production build | `next build --webpack` compiles; 109 pages generated (Turbopack cannot build in this worktree: its `node_modules` is a link outside the project root, a pre-existing environment limit) |
| Migration 068 on a scratch Postgres | 17 checks: every alert case present, every healthy case absent, payment/provider ids never returned, missing tables reported as unavailable, grants service_role only, nothing written |
| 068 performance | about 0.3 s at 50,000 purchases and orders plus 200,000 events (in-browser Postgres); the API statement timeout is 8 s |
| Real browser, real client code, synthetic data | 36 renders (9 views x light/dark x desktop/phone): 0 contrast failures on computed text colours, 0 horizontal overflow. 35 interaction checks pass: Light/Dark/System follow the OS, persist across reload, alert links land on the right row, search and filters, inline save feedback, disabled AI Solver inert, all-clear state |

Not verified here: the live Admin behind Google sign-in with Production data (no Admin credentials), and migration 068 on the real database
(not applied).
