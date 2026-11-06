# Admin usability and operational improvements (2026-11-06)

Admin-only. Same design system and Light/Dark/System themes. No change to generation, payment, fulfilment, moderation, prompts, models,
cost calculation or the customer storefront. Built on the deployed Production commit `344fc636` (Codex's beta plus the incident
acknowledgement feature), so nothing deployed is overwritten.

## What changed

| Area | Change |
|---|---|
| Collapsible sections | Every major panel on every tab has a header button (`aria-expanded`, keyboard operable). Closed, it shows its title and a one-line summary of the essential numbers or status. Choices are remembered in this browser (`liten.admin.sections`). **Expand all / Collapse all** on every tab. A link into a collapsed section opens it first. Content stays mounted while closed. Detail and event tables start closed; the incident queue and headline numbers start open. |
| Incident workflow | Five workflow statuses, **separate from severity**: **Urgent** (stays first in the active queue, and counts toward the alert badge), **Known issue, being handled**, **Testing / sample data**, **Resolved** (leave the active queue), **Archived** (history). A note on any of them (required for Known and Resolved). The queue has Active / Acknowledged / Archived views with separate counts. **Restore** returns an incident to the active queue. Every change is kept as history (the current mark is closed, not overwritten) and shown on the card. |
| Automatic reopening | A mark only holds while the incident is in the status it was marked in. If the underlying status changes (for example Held for review to Error), the incident returns to the active queue and the card says what changed. Severity changing over time (a Warning that becomes Critical because it is older) does **not** reopen a mark by itself. |
| Fulfilment | Orders are a **Month, Week, Day, order** hierarchy. Each level opens and closes independently and shows order count, paid retail total and an exception badge when closed. Newest month and two newest weeks open, older closed; while a filter or search is active every matching period opens. Quick filters: All, Needs action, Awaiting artwork, In production, Shipped (each with a count). Search works inside the hierarchy. Alert links open the right month, week and day. The list is read up to 500 orders (was 40). |
| Overview | Three questions in order: **Is something broken?** (status tiles + the incident queue), **Are people using LITEN?** (visitors, sessions, photo uploads, AI creation requests, pieces saved, generation failures; revenue, paid orders, new customers), **Where are they dropping out?** (conversion funnel + sessions per day). AI creation detail is a closed section. |
| Marketing | Traffic at a glance, the same funnel, and sources as bars (visits, paid, rate from 20 visits) replace the large tables. Live activity, Visitor journeys, and Campaigns/rooms/pages are closed sections with a summary. |
| Other tabs | Engine, Customers, Health and Controls panels are collapsible sections. Behaviour, endpoints and permissions unchanged. |

### Missing data is never zero

Funnel stages come from `lib/admin/funnel.ts`. A stage whose event has never been recorded reads **Not tracked** with no number and no
bar. When tracking cannot be confirmed (the evidence function is not installed) a 0 reads **Unknown**. A step rate is shown only when both
stages were recorded, the earlier stage is above zero, there are at least 30 sessions, and the step does not exceed the stage before it; it
names the stage it is measured against. KPI tiles that cannot be measured say **Not available** or **Not tracked**, never 0.

### Fulfilment details worth knowing

* Dates are grouped in **Pacific time** (the same zone the Live activity "By day" table already uses), so an order placed at 8 pm Pacific is on that day.
* A period's money is the retail total of orders with a recorded payment, excluding cancelled. If a list does not say who paid, totals are not shown.
* "Needs action" = status error or held, or an open Critical/Warning incident for that order.
* Orders with an unreadable date are listed under "Date not recorded", not dropped.

## Migration requirement

| Migration | Needed for | Safe to apply? |
|---|---|---|
| **070** `admin_incident_acks` (already delivered, applied separately) | the whole workflow | table only |
| **071** `admin_incident_workflow` (new) | **Urgent** and **Archived** only | one constraint on the 070 table |

`071` drops and re-adds one check constraint so the allowed statuses are `urgent, known, test, resolved, archived`. It touches no row,
column, grant or other object. Existing rows (`test`, `resolved`, `known`) remain valid. It is re-runnable. It fails loudly ("relation does
not exist") if 070 has not been applied, and changes nothing. 069 is the beta's and is not touched.

**Without 071** everything works except Urgent and Archived: choosing either shows "Urgent and Archived need migration 071" and nothing
moves. **Without 070** the workflow controls are not offered and the Needs attention panel says so. Apply order: 070, then 071.

Verify with `docs/GOVERNANCE/admin-workflow-verify.sql` (read-only). Rollback of 071 is in that file.

## Safety properties

* Changing a workflow status writes one note in `admin_incident_acks`. It never changes an order, purchase, payment or fulfilment record (tested: the only table the endpoint writes is that one).
* Admin session required; Production-only writes; the audit row is written **before** the change and a change that cannot be audited is refused (`ADMIN_SECURITY_V2`).
* `service_role` may read, insert and set `revoked_at` on the table; it cannot delete or edit a note, reason or key. Browser roles hold nothing. Tested on a real Postgres engine.
* Keys accepted are only those Admin itself produces (`order:`, `purchase:`, `gift:`, `incident:`).
* "Launch AI Solver" remains a disabled placeholder.

## Known limitations

* The Fulfilment list is the latest 500 orders; older orders are not listed (the total count is shown). The totals shown on the cards above it are all-time and unchanged.
* The wider order list is a direct read-only query of `print_orders` (no migration). If it fails, the original 40 are used and the page says so.
* Hierarchy open/closed choices inside Fulfilment are per visit; the section-level choices are remembered.
* Reopening depends on the incident's status label; a change that does not change the label is not noticed.
