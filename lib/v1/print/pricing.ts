// lib/v1/print/pricing.ts
//
// THE ONE PLACE A PROMOTIONAL PRICE IS DECIDED. The regular retail price stays where it was approved (SkuEntry.retailCents in sku-map.ts); this file adds the Holiday 2026 price per SKU and
// answers "what does this SKU cost right now". The catalog (catalog.ts), the Gift Shop checkout (gift/orders.ts) and the Print Shop routes (via sellableSku) all read it, so the product
// configuration, the cart, the Stripe line and the stored order are the same number. There is exactly one price per SKU at any moment: a promotion REPLACES the regular price, nothing stacks.
// Prodigi cost and shipping are not touched here.
//
// An order stores the unit price it was sold at (items[].retailCents) and payment verification reads that stored value, so changing or ending a promotion never changes an order that exists.

import type { PricePoint } from './catalog-types'

export type { PricePoint }

export const HOLIDAY_2026 = {
  id: 'holiday-2026',
  label: 'Holiday 2026',
  headline: 'Up to 35% Off Personalized Art & Gifts',
  /**
   * Approved window: November 1, 2026 12:00 AM through December 25, 2026 11:59:59 PM, America/Los_Angeles. Stored as UTC instants; `endsAt` is EXCLUSIVE, so regular prices resume at December 26 00:00 Pacific.
   * Nov 1 00:00 is still PDT (UTC-7; clocks fall back at 02:00 that morning) = 07:00Z. Dec 26 00:00 is PST (UTC-8) = 08:00Z. null = no limit.
   */
  startsAt: '2026-11-01T07:00:00.000Z' as string | null,
  endsAt: '2026-12-26T08:00:00.000Z' as string | null,
}

/** Approved Holiday 2026 unit prices, USD cents, by Prodigi SKU: the 48 paper, canvas and frame SKUs, the mug and the card. */
export const HOLIDAY_2026_CENTS: Readonly<Record<string, number>> = {
  'GLOBAL-FAP-8X8': 2465, 'GLOBAL-FAP-12X12': 3520, 'GLOBAL-FAP-16X16': 3780, 'GLOBAL-FAP-20X20': 4160, 'GLOBAL-FAP-8X12': 2950, 'GLOBAL-FAP-12X18': 3520, 'GLOBAL-FAP-16X24': 3835, 'GLOBAL-FAP-20X30': 5135,
  'GLOBAL-HPR-8X8': 2730, 'GLOBAL-HPR-12X12': 3510, 'GLOBAL-HPR-16X16': 4485, 'GLOBAL-HPR-20X20': 5460, 'GLOBAL-HPR-8X12': 3120, 'GLOBAL-HPR-12X18': 4320, 'GLOBAL-HPR-16X24': 4810, 'GLOBAL-HPR-20X30': 7425,
  'GLOBAL-CAN-8X8': 4720, 'GLOBAL-CAN-12X12': 5520, 'GLOBAL-CAN-16X16': 7120, 'GLOBAL-CAN-20X20': 8925, 'GLOBAL-CAN-8X12': 4720, 'GLOBAL-CAN-12X18': 6715, 'GLOBAL-CAN-16X24': 8720, 'GLOBAL-CAN-20X30': 10425,
  'GLOBAL-FRA-CAN-8X8': 6715, 'GLOBAL-FRA-CAN-12X12': 9900, 'GLOBAL-FRA-CAN-16X16': 10965, 'GLOBAL-FRA-CAN-20X20': 14365, 'GLOBAL-FRA-CAN-8X12': 7565, 'GLOBAL-FRA-CAN-12X18': 10115, 'GLOBAL-FRA-CAN-16X24': 13515, 'GLOBAL-FRA-CAN-20X30': 18615,
  'GLOBAL-CFP-8X8': 7565, 'GLOBAL-CFP-12X12': 8415, 'GLOBAL-CFP-16X16': 10115, 'GLOBAL-CFP-20X20': 11120, 'GLOBAL-CFP-8X12': 8900, 'GLOBAL-CFP-12X18': 10900, 'GLOBAL-CFP-16X24': 10425, 'GLOBAL-CFP-20X30': 13425,
  'GLOBAL-CFPM-8X8': 9400, 'GLOBAL-CFPM-12X12': 10900, 'GLOBAL-CFPM-16X16': 10965, 'GLOBAL-CFPM-20X20': 12665, 'GLOBAL-CFPM-8X12': 9900, 'GLOBAL-CFPM-12X18': 10965, 'GLOBAL-CFPM-16X24': 12665, 'GLOBAL-CFPM-20X30': 14320,
  'GLOBAL-MUG-W': 1699,
  'GLOBAL-GRE-MOH-7X5-BLA': 799,
}

/** The greeting card bought alongside another physical product that carries the SAME approved artwork, in the same order (applied at checkout: gift/orders.ts). */
export const CARD_SKU = 'GLOBAL-GRE-MOH-7X5-BLA'
export const CARD_ADD_ON_CENTS = 599

export function promotionActive(now: number = Date.now()): boolean {
  const { startsAt, endsAt } = HOLIDAY_2026
  if (startsAt && now < Date.parse(startsAt)) return false
  if (endsAt && now >= Date.parse(endsAt)) return false
  return true
}

const whole = (regular: number, price: number) => regular > 0 && price < regular ? Math.floor(((regular - price) / regular) * 100) : 0

/** The price of one SKU at `now`. `regularCents` is the approved regular price from the catalog. Never throws; a SKU with no promotion price is simply at its regular price. */
export function pricePoint(sku: string, regularCents: number, now: number = Date.now()): PricePoint {
  const promo = HOLIDAY_2026_CENTS[sku]
  const discounted = promotionActive(now) && typeof promo === 'number' && promo < regularCents
  const priceCents = discounted ? promo : regularCents
  const addOn = sku === CARD_SKU && promotionActive(now) && CARD_ADD_ON_CENTS < priceCents
    ? { priceCents: CARD_ADD_ON_CENTS, savingsCents: regularCents - CARD_ADD_ON_CENTS, savingsPercent: whole(regularCents, CARD_ADD_ON_CENTS), requires: 'same_artwork_companion' as const } : null
  return {
    regularCents, priceCents, savingsCents: regularCents - priceCents, savingsPercent: whole(regularCents, priceCents),
    promotion: discounted ? { id: HOLIDAY_2026.id, label: HOLIDAY_2026.label, headline: HOLIDAY_2026.headline } : null,
    addOn,
  }
}

/**
 * Which card lines are priced at the add-on. `lines` are the order's lines with the identity of the approved artwork each one is built on (null = unknown). A card line is eligible when at least one
 * OTHER, non-card line in the same order has the same non-null artwork identity. Returns the indexes of the eligible card lines. Pure: no cart, promotion or catalog state of its own.
 */
export function addOnCardLines(lines: ReadonlyArray<{ sku: string; artworkId: string | null }>, now: number = Date.now()): Set<number> {
  const out = new Set<number>()
  if (!promotionActive(now)) return out
  lines.forEach((l, i) => {
    if (l.sku !== CARD_SKU || !l.artworkId) return
    if (lines.some((o, j) => j !== i && o.sku !== CARD_SKU && o.artworkId === l.artworkId)) out.add(i)
  })
  return out
}

/**
 * Unit prices for the lines of ONE Print Shop order (quote and checkout both call this, so they cannot differ). `regularCents` is each line's charged catalog price; a card line that qualifies for the
 * add-on (same owned artwork `artworkId` on another non-card line) is priced at the add-on for every copy. Same rule and same function as the Gift Shop checkout.
 */
export function printLineUnitCents(lines: ReadonlyArray<{ sku: string; priceCents: number; artworkId: string | null }>, now: number = Date.now()): number[] {
  const eligible = addOnCardLines(lines.map(l => ({ sku: l.sku, artworkId: l.artworkId })), now)
  return lines.map((l, i) => eligible.has(i) ? Math.min(CARD_ADD_ON_CENTS, l.priceCents) : l.priceCents)
}
