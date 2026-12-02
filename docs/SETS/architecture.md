# Sets: achievement architecture (development branch cc/sets)

Not merged into the desktop acceptance build. Nothing here is on the stable preview or Production.

## Parts

| Part | File |
|---|---|
| Catalog (data only) | `lib/sets/catalog.ts` |
| Offered effects snapshot (label, image, World) | `lib/sets/effects.ts` |
| Progress rules (pure) | `lib/sets/progress.ts` |
| Server reads and the optional ledger | `lib/sets/store.ts` |
| Public view and API | `lib/sets/view.ts`, `app/api/v1/sets/route.ts` |
| Badge artwork | `public/sets/medallion.next.js` |
| Gallery and expanded achievement | `public/sets.next.html`, `public/sets/` |

## Eligibility

The server derives progress from the signed-in customer's own finished `portfolio_items`. The browser sends nothing that affects it.
Anyone can read the catalog; progress needs a signed-in session.

## Persistence

Artwork is retained for one year, so progress derived only from artwork would eventually disappear.
Migration `074_sets_progress.sql` adds an append-only ledger (`set_progress`, `set_awards`). **It is not applied.** Preview and Production share one database, so it needs approval.
Until then the API reads only, writes nothing, and reports `persisted: false`.
The ledger records slots when the customer's Sets are read; a read at least once within the retention year is enough. Recording at generation time is a later, separate change.

## Rewards

Every edition reports `reward.state = "to_be_announced"`. There is no reward table, redemption action, prompt or frequency rule. These wait for approval.

## Not built yet

My Sets module in the Worlds, Effects and My Collection rails; collector seals on Studio effect cards; homepage promotion (Checkpoint C). Reward integration (Checkpoint D).
