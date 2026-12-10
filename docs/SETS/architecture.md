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

## Final Sets implementation (cc/sets-integrated, 2026-12-07)

- **Catalogue**: 27 achievements across Portraits, Pets, Groups and Cross-Series (`lib/sets/catalog.ts`). Men/Women variants of an effect count as one family; reward effects never count toward qualifying progress.
- **Rewards**: ten exclusive effects (`lib/sets/rewards.ts`). The verbatim master prompts live server-side only in `lib/sets/reward-prompts.ts`; one master prompt per reward, nothing appended.
- **Redemption**: complimentary, one creation per earned achievement (Triple Crown: one creation in a chosen eligible Series). `reserve_set_reward` reserves on accept, `consumeReward` on successful completion, `releaseReward` on permanent failure. A reward is a one-item `origin='reward'` portfolio rendered by `renderReward`.
- **Surfaces**: My Sets (`/sets`), reward creation (`/reward`), homepage promotion, rail modules and effect-card seals, achievement celebration. Medals (`medal.next.js`) draw graduated pips live from the manifest anchor; the reward fan deck (`deck.next.js`) is shared by the homepage and My Sets.
- **Database**: migration 074 creates `set_progress`, `set_awards`, `set_reward_redemptions`, widens `portfolios_origin_purchase_check` and adds `reserve_set_reward`. It is NOT applied. Until it is, the API derives progress from completed artwork (`persisted:false`) and reward creation answers `rewards_unavailable` (503).

## Final medallion integration (2026-12-08)

The ten approved transparent 320 x 320 WebP medallions replace the previous medal art (`public/sets/medals/<id>.webp`, byte-identical to the supplied files; edges checked on ivory and oxblood). The medal component (`medal.next.js`) now draws the name (Inter Medium) and the graduated live pips beneath the medallion, directly on the interface background: no dark panel, no card border. Selection scales to 112% with a soft champagne glow behind the artwork only; pips stay reserved for real progress. Names are hidden where a title already sits beside the medal (catalog rows, detail head, celebration notice). The rail module sits on the ivory rail background with no panel.

## Typography across the experience (2026-12-08)

`public/type-system.next.css` (final layer on every `*.next.html` page; masthead-only `type-masthead.next.css` on Sets and reward) extends the Sets type system: Cormorant Garamond Semibold for h1/h2 and editorial titles, Inter for navigation, breadcrumbs, rail headings (Effects List, Current Selection), buttons, card labels, descriptions and supporting text. Inter and Cormorant Garamond are self-hosted in `public/fonts/` (OFL) because the Gift Shop and Print Shop pages have a strict content-security policy that blocks Google Fonts. Rules use `!important` with raised specificity because the page styles are id-specific; they change type only, not layout or colour.

## Mobile Sets, Collect Your Reward, analysis animation (2026-12-08)

- `collect.next.js`: one **Collect Your Reward** button for My Sets and the expanded achievement. Incomplete: muted but interactive, names the outstanding effects (Master Curator: remaining distinct Artists Studio effects; Triple Crown: outstanding Series). Complete: illuminated gold, existing reward journey. Redeemed: View Your Reward. Signed out: discovery stays public; the muted button asks for sign-in. Entitlement rules are the server's; with rewards disabled (074 unapplied) a complete Set shows the muted button with "reward creation opens soon".
- Mobile My Sets: status dropdown, 3 x 2 medallions at 72px, compact header; the intro note shows on the first visit only (`liten.sets.intro`).
- Contextual strip on phones: four 46px medallions, no panel; achievements of the current World first.
- `native-gallery.next.js`: the photo-analysis magnifying glass and "Analyzing your photo…" now also appear on the stage (a third down), only while the upload panel reports aria-busy.

## Mobile experience refinement (2026-12-10)

- Front door (below 1024px): `mobile.next.js` shows an introduction at `/homepage-semicircle.next.html`; `?studio=1` is the unchanged Series composition.
- Breadcrumbs below 1024px: bordered back chevron plus the customer's own choices (`elastic-nav.next.js` `.m-crumbs`). Back uses history when the previous page is ours. Desktop band unchanged.
- Worlds: mobile cards use `simplified/assets/worlds/mobile-wide/` (re-cut from full originals). No larger original exists for Groups Elemental (`worlds_groups_materials.jpg`).
- Effects: no source panel; Continue appears on selection (`native-pending` while awaiting a photo); Men/Women on the heading row. Shape carries the photo/effect summary and Change photo.
- Analysis shows inside the upload window (`photo-ui.next.js` `.sc-analysis`).
- Sign-in copy is "Your Personal Collection" in `signin-original.next.js` and the inline modal of each Studio page.
- Boot: `boot.next.js` covers until the final layout is built (desktop: page script; below 1024px: `mobile.next.js`). `mobile.next.css` and the type stylesheets load in `<head>`.
- Artwork detail: `sets/artwork-medals.next.js` overlays medallions for achievements the artwork counts toward (`effects[].match` from the API includes Portraits woman variants).
- Achievement below 1024px: `phoneDetail()` in `sets.next.js`.
