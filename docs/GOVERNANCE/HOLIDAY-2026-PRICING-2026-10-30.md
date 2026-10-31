# Holiday 2026 pricing (2026-10-30)

Backend only. Nothing deployed, no migration. One module decides the price: `lib/v1/print/pricing.ts`. Regular prices stay in `sku-map.ts` (unchanged); the holiday price per SKU is `HOLIDAY_2026_CENTS`.

## Rules implemented
- One price per SKU at any moment. The holiday price REPLACES the regular price; nothing stacks. A holiday price equal to the regular price shows no promotion (`pricing.promotion === null`, savings 0).
- Window: `HOLIDAY_2026.startsAt / endsAt` (UTC, both null = open). NO DATES WERE SUPPLIED, so the promotion is open-ended; set `endsAt` to end it. The window is read on every call, so no rebuild is needed; `catalogVersion` changes with the price.
- Catalog `retailCents` is now THE CHARGED UNIT PRICE (holiday or regular). The cart, Stripe lines, `PrintOrderItem.retailCents`, payment verification and the Print Shop `quote`/`checkout` all read that one value (`sellableSku` returns the same number).
- Orders keep the unit price they were sold at (`items[].retailCents`, plus the frozen product snapshot). Payment verification reads the stored order, never the catalog. An UNPAID order is re-priced if the customer returns to checkout after the promotion changed (new Stripe session); a PAID order is never touched.
- Prodigi cost, quotes and shipping are not read or changed.

## Card add-on ($5.99)
Applied at Gift checkout (`gift/orders.ts`) per card LINE: priced $5.99 per unit (all copies of that line) when the same order has at least one OTHER, non-card physical line (print, canvas, frame, mug) made from the SAME approved artwork. Artwork identity is the pinned composition's `artworkSha256` (product-first and Collection sessions); a session that pins no compositions sells one artwork, the selected preview. A line with no known identity never gets the add-on. Two cards alone are $7.99 each. No new cart or promotion engine: it is one pure function (`addOnCardLines`) and one unit price per line. Limitation: the add-on is decided at checkout; before that the cart can only say "$5.99 when bought with another product made from the same artwork" (`pricing.addOn`). The checkout response `lines[]` is authoritative.

## Frontend contract
Catalog product / availability product / `GET /print/source` size entries carry:
```
pricing: { regularCents, priceCents, savingsCents, savingsPercent,           // whole %, rounded down
           promotion: { id, label, headline } | null,                         // null when no actual discount
           addOn: { priceCents: 599, savingsCents, savingsPercent, requires: 'same_artwork_companion' } | null }   // card only
retailCents === pricing.priceCents                                            // the unit price charged
```
Show the regular price (struck through) and the savings only when `pricing.promotion !== null`. Headline: "Up to 35% Off Personalized Art & Gifts" (`promotion.headline`; deepest actual discount is exactly 35%). Print Shop `source` sizes: `cents` (charged), `regularCents`, `savingsPercent`.
Gift checkout response adds `lines: [{ lineId, productId, copies, regularCents, unitCents, addOn }]`; `totals.itemsCents` is exactly the sum of `unitCents x copies`; Stripe charges the same amounts. Final checkout price = `totals.totalCents` (items + Prodigi shipping).

## Margin check (contribution = price - Prodigi cost - Stripe 2.9% + $0.30 - $4 AI acquisition, per standalone order)
All paper, canvas and framed SKUs are at or above 45% EXCEPT Fine Art 8x12 at $29.00 (44.3%). RESOLVED 2026-10-31: its regular and holiday price are both $29.50 (cost $11.00, Stripe $1.16, contribution $13.34 = 45.2%), still no discount shown, so no paper, canvas or framed SKU is below the floor. (Minimum otherwise: Gallery Canvas 20x30 45.0%, Classic Frame 16x24 45.0%.) Mug 38.5% and card 15.1% are exempt; the add-on card is still positive at $5.99 (cost $2.25, Stripe $0.47). Costs are Prodigi sandbox quotes (2026-10-15 / 10-18), one copy to the US, black frames, Budget shipping for the mug.


## Finalized 2026-10-31
- Window: `HOLIDAY_2026.startsAt = 2026-11-01T07:00:00Z` (Nov 1 00:00 PDT) and `endsAt = 2026-12-26T08:00:00Z` (Dec 26 00:00 PST), exclusive: Dec 25 23:59:59.999 Pacific is the last promotional instant. Regular prices resume at Dec 26 00:00 Pacific. The add-on follows the same window.
- Fine Art 8x12: regular and holiday $29.50 (sku-map.ts and the holiday map), no promotion shown.
- Print Shop add-on: `/print/checkout` and `/print/quote` price lines through `printLineUnitCents` (pricing.ts), which calls the same `addOnCardLines` the Gift checkout uses. Artwork identity is the line's `renderId` (the owned piece). A card line beside another non-card line with the same `renderId` is $5.99 for every copy. `/print/quote` takes an optional `renderId` per item so its subtotal matches checkout; without it the quote shows $7.99.
