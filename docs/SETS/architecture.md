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

`lib/sets/rewards.ts` holds the supplied rewards (none yet) and the server rules. States: `to_be_announced` (nothing supplied),
`locked` (supplied, Set not earned; artwork shown unobscured), `available` (earned), `redeemed`.
`mayRedeem` is the gate a future redemption action must pass, on progress the server computed itself.
There is no redemption action, redemption table or generation for rewards: `redeemed` can be displayed but nothing produces it.

### To supply a reward

One per Set edition (a Series edition, or the cross-Series one):

| Field | Note |
|---|---|
| Set and edition | e.g. Glassmaker, Pets |
| Effect id and name | a new id; it must not be an effect already offered in the Studio |
| Artwork | the picture shown before and after earning |
| Description | one or two sentences |
| Generation prompt | goes into the series engine, never into the browser-visible list |

Still to decide: how often an earned reward may be used (one use is assumed), and whether a redemption is free of the $1.99 charge for one artwork or more.

## Rail module and seals

`public/sets/rail.next.js`: five badges for the current Series (nearest to completion first, then earned, then not started; editions not offered are left out).
Worlds: foot of the rail; hidden while hovered effect names need the space. Effects: between the Effects List and Current Selection when both keep
their size; otherwise its heading and View All under Current Selection; otherwise hidden. My Collection: below the artwork controls, shrinking the same way.
Below 1024px it is a strip at the end of the screen's own content. Not on Series, Shape or Print Shop.
Collected effects carry a gold seal in the card's upper right corner.

## Not built yet

Reward redemption and generation. Recording progress at generation time. Acceptance of the badge artwork and of the proposed eligibility.
