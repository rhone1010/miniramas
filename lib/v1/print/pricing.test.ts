// Holiday 2026 pricing: the approved schedule over all 50 SKUs, the regular prices preserved, one price at a time (nothing stacks), the margin floor, and the catalog / Print Shop reading the same number.

import { describe, it, expect, vi } from 'vitest'

// Holiday 2026 prices apply only inside the promotion window (2026-11-01 .. 2026-12-26 Pacific), so these tests pin the clock to a day inside it.
vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-01T20:00:00Z'))
import fs from 'node:fs'
import { HOLIDAY_2026, HOLIDAY_2026_CENTS, CARD_SKU, CARD_ADD_ON_CENTS, pricePoint, promotionActive, addOnCardLines } from './pricing'
import { allProducts, catalogResponse, catalogVersion, sellableSku, printShopCatalog } from './catalog'
import { SKU_MAP, allSkus, type PrintFinish, type PrintSize } from './sku-map'

/** The regular prices as approved before the promotion (sku-map.ts at 4634084e and the 2026-10-23 owner decision). */
const REGULAR: Record<string, number> = {
  'GLOBAL-FAP-8X8': 2900, 'GLOBAL-FAP-12X12': 4400, 'GLOBAL-FAP-16X16': 5400, 'GLOBAL-FAP-20X20': 6400, 'GLOBAL-FAP-8X12': 2950, 'GLOBAL-FAP-12X18': 4400, 'GLOBAL-FAP-16X24': 5900, 'GLOBAL-FAP-20X30': 7900,
  'GLOBAL-HPR-8X8': 3900, 'GLOBAL-HPR-12X12': 5400, 'GLOBAL-HPR-16X16': 6900, 'GLOBAL-HPR-20X20': 8400, 'GLOBAL-HPR-8X12': 3900, 'GLOBAL-HPR-12X18': 5400, 'GLOBAL-HPR-16X24': 7400, 'GLOBAL-HPR-20X30': 9900,
  'GLOBAL-CAN-8X8': 5900, 'GLOBAL-CAN-12X12': 6900, 'GLOBAL-CAN-16X16': 8900, 'GLOBAL-CAN-20X20': 11900, 'GLOBAL-CAN-8X12': 5900, 'GLOBAL-CAN-12X18': 7900, 'GLOBAL-CAN-16X24': 10900, 'GLOBAL-CAN-20X30': 13900,
  'GLOBAL-FRA-CAN-8X8': 7900, 'GLOBAL-FRA-CAN-12X12': 9900, 'GLOBAL-FRA-CAN-16X16': 12900, 'GLOBAL-FRA-CAN-20X20': 16900, 'GLOBAL-FRA-CAN-8X12': 8900, 'GLOBAL-FRA-CAN-12X18': 11900, 'GLOBAL-FRA-CAN-16X24': 15900, 'GLOBAL-FRA-CAN-20X30': 21900,
  'GLOBAL-CFP-8X8': 8900, 'GLOBAL-CFP-12X12': 9900, 'GLOBAL-CFP-16X16': 11900, 'GLOBAL-CFP-20X20': 13900, 'GLOBAL-CFP-8X12': 8900, 'GLOBAL-CFP-12X18': 10900, 'GLOBAL-CFP-16X24': 13900, 'GLOBAL-CFP-20X30': 17900,
  'GLOBAL-CFPM-8X8': 9400, 'GLOBAL-CFPM-12X12': 10900, 'GLOBAL-CFPM-16X16': 12900, 'GLOBAL-CFPM-20X20': 14900, 'GLOBAL-CFPM-8X12': 9900, 'GLOBAL-CFPM-12X18': 12900, 'GLOBAL-CFPM-16X24': 14900, 'GLOBAL-CFPM-20X30': 17900,
  'GLOBAL-MUG-W': 1999, 'GLOBAL-GRE-MOH-7X5-BLA': 799,
}
/** Prodigi sandbox item cost for one copy to the US (docs/GOVERNANCE/prodigi-catalog-verified-2026-10-15.json; the mug and card at 2026-10-18). USD. */
const COST: Record<string, number> = {
  'GLOBAL-FAP-8X8': 8, 'GLOBAL-FAP-12X12': 13, 'GLOBAL-FAP-16X16': 14, 'GLOBAL-FAP-20X20': 16, 'GLOBAL-FAP-8X12': 11, 'GLOBAL-FAP-12X18': 14, 'GLOBAL-FAP-16X24': 15, 'GLOBAL-FAP-20X30': 20,
  'GLOBAL-HPR-8X8': 9, 'GLOBAL-HPR-12X12': 12, 'GLOBAL-HPR-16X16': 18, 'GLOBAL-HPR-20X20': 23, 'GLOBAL-HPR-8X12': 11, 'GLOBAL-HPR-12X18': 17, 'GLOBAL-HPR-16X24': 20, 'GLOBAL-HPR-20X30': 32,
  'GLOBAL-CAN-8X8': 20, 'GLOBAL-CAN-12X12': 24, 'GLOBAL-CAN-16X16': 32, 'GLOBAL-CAN-20X20': 42, 'GLOBAL-CAN-8X12': 20, 'GLOBAL-CAN-12X18': 29, 'GLOBAL-CAN-16X24': 40, 'GLOBAL-CAN-20X30': 50,
  'GLOBAL-FRA-CAN-8X8': 30, 'GLOBAL-FRA-CAN-12X12': 40, 'GLOBAL-FRA-CAN-16X16': 52, 'GLOBAL-FRA-CAN-20X20': 70, 'GLOBAL-FRA-CAN-8X12': 34, 'GLOBAL-FRA-CAN-12X18': 48, 'GLOBAL-FRA-CAN-16X24': 64, 'GLOBAL-FRA-CAN-20X30': 87,
  'GLOBAL-CFP-8X8': 35, 'GLOBAL-CFP-12X12': 38, 'GLOBAL-CFP-16X16': 46, 'GLOBAL-CFP-20X20': 52, 'GLOBAL-CFP-8X12': 37, 'GLOBAL-CFP-12X18': 44, 'GLOBAL-CFP-16X24': 50, 'GLOBAL-CFP-20X30': 65,
  'GLOBAL-CFPM-8X8': 38, 'GLOBAL-CFPM-12X12': 44, 'GLOBAL-CFPM-16X16': 50, 'GLOBAL-CFPM-20X20': 60, 'GLOBAL-CFPM-8X12': 40, 'GLOBAL-CFPM-12X18': 50, 'GLOBAL-CFPM-16X24': 60, 'GLOBAL-CFPM-20X30': 70,
  'GLOBAL-MUG-W': 5.65, 'GLOBAL-GRE-MOH-7X5-BLA': 2.25,
}
/** The one SKU that misses the 45% floor at its approved holiday price (reported, never silently changed). */
const BELOW_FLOOR: string[] = []          // Fine Art 8x12 at $29.50 is 45.2%: no SKU is below the floor

const skus = Object.keys(REGULAR)
const sellable = () => allProducts().filter(p => p.status === 'launch')
const NOW = Date.parse('2026-12-01T00:00:00Z')

describe('the approved holiday schedule', () => {
  it('covers exactly the 50 SKUs the catalog sells, each once, and the catalog sells nothing else', () => {
    expect(skus.length).toBe(50); expect(Object.keys(HOLIDAY_2026_CENTS).sort()).toEqual([...skus].sort())
    expect(sellable().map(p => p.sku).sort()).toEqual([...skus].sort())
  })
  it('the regular price of every SKU is exactly what was approved: the promotion changes no sku-map price', () => {
    for (const e of allSkus()) if (REGULAR[e.sku] !== undefined) expect(e.retailCents, e.sku).toBe(REGULAR[e.sku])
  })
  it('no holiday price exceeds its regular price, and the deepest discount is within the "up to 35%" headline', () => {
    let deepest = 0
    for (const sku of skus) { expect(HOLIDAY_2026_CENTS[sku], sku).toBeLessThanOrEqual(REGULAR[sku]); deepest = Math.max(deepest, 1 - HOLIDAY_2026_CENTS[sku] / REGULAR[sku]) }
    expect(deepest).toBeLessThanOrEqual(0.35 + 1e-9); expect(HOLIDAY_2026.headline).toBe('Up to 35% Off Personalized Art & Gifts')
  })
  it('each SKU is priced as approved while the promotion is open: the catalog, the Print Shop lookup and the pricing fields all give the same number', () => {
    const expected: Record<string, number> = { 'GLOBAL-FAP-8X8': 2465, 'GLOBAL-FAP-20X30': 5135, 'GLOBAL-HPR-20X30': 7425, 'GLOBAL-CAN-20X30': 10425, 'GLOBAL-FRA-CAN-20X30': 18615, 'GLOBAL-CFP-16X24': 10425, 'GLOBAL-CFPM-20X30': 14320, 'GLOBAL-MUG-W': 1699, 'GLOBAL-GRE-MOH-7X5-BLA': 799 }
    for (const p of sellable()) {
      expect(p.pricing!.priceCents, p.sku).toBe(Math.min(HOLIDAY_2026_CENTS[p.sku], REGULAR[p.sku])); expect(p.retailCents, p.sku).toBe(p.pricing!.priceCents); expect(p.pricing!.regularCents, p.sku).toBe(REGULAR[p.sku])
      expect(sellableSku(p.size as PrintSize, p.family as PrintFinish).retailCents, p.sku).toBe(p.retailCents)
      if (expected[p.sku] !== undefined) expect(p.retailCents, p.sku).toBe(expected[p.sku])
    }
  })
  it('a promotion shows only where an actual discount applies: equal-price SKUs report no promotion, no savings and no regular price to strike through', () => {
    const equal = skus.filter(s => HOLIDAY_2026_CENTS[s] === REGULAR[s]).sort()
    expect(equal).toEqual(['GLOBAL-CFPM-8X12', 'GLOBAL-CFPM-8X8', 'GLOBAL-CFPM-12X12', 'GLOBAL-CFP-12X18', 'GLOBAL-CFP-8X12', 'GLOBAL-FAP-8X12', 'GLOBAL-FRA-CAN-12X12', 'GLOBAL-GRE-MOH-7X5-BLA'].sort())
    for (const p of sellable()) {
      const pr = p.pricing!
      if (equal.includes(p.sku)) expect(pr, p.sku).toMatchObject({ promotion: null, savingsCents: 0, savingsPercent: 0, priceCents: pr.regularCents })
      else { expect(pr.promotion, p.sku).toMatchObject({ id: 'holiday-2026' }); expect(pr.savingsCents).toBe(pr.regularCents - pr.priceCents); expect(pr.savingsPercent).toBeGreaterThan(0) }
    }
  })
  it('savingsPercent is whole and never overstates the discount', () => {
    expect(pricePoint('GLOBAL-MUG-W', 1999, NOW)).toMatchObject({ priceCents: 1699, savingsCents: 300, savingsPercent: 15 })
    expect(pricePoint('GLOBAL-FAP-8X8', 2900, NOW)).toMatchObject({ priceCents: 2465, savingsPercent: 15 })
    expect(pricePoint('GLOBAL-FAP-12X12', 4400, NOW)).toMatchObject({ priceCents: 3520, savingsPercent: 20 })
    expect(pricePoint('GLOBAL-FAP-20X30', 7900, NOW).savingsPercent).toBe(35)          // 35.0%: exactly the headline
  })
})

describe('one price at a time (no stacking)', () => {
  it('pricePoint takes the regular price and returns ONE price: the holiday price replaces it, applying it twice or to an already reduced price changes nothing', () => {
    for (const sku of skus) {
      const a = pricePoint(sku, REGULAR[sku], NOW), again = pricePoint(sku, a.priceCents, NOW)
      expect(a.priceCents, sku).toBeLessThanOrEqual(REGULAR[sku]); expect(a.priceCents, sku).toBe(Math.min(HOLIDAY_2026_CENTS[sku], REGULAR[sku]))
      expect(again.priceCents, sku).toBe(Math.min(HOLIDAY_2026_CENTS[sku], a.priceCents))
    }
  })
  it('a SKU without a holiday price, or with one above its regular price, is sold at its regular price', () => {
    expect(pricePoint('GLOBAL-NOPE', 5000, NOW)).toMatchObject({ priceCents: 5000, promotion: null, savingsPercent: 0 })
    expect(pricePoint('GLOBAL-FAP-8X8', 2000, NOW)).toMatchObject({ priceCents: 2000, promotion: null })
  })
  it('the approved window: Nov 1 2026 00:00 through Dec 25 2026 23:59:59 America/Los_Angeles, December 26 exclusive; the window is read per call', () => {
    expect([HOLIDAY_2026.startsAt, HOLIDAY_2026.endsAt]).toEqual(['2026-11-01T07:00:00.000Z', '2026-12-26T08:00:00.000Z'])
    const pt = (iso: string, tz: string) => new Date(iso).toLocaleString('en-US', { timeZone: tz, hour12: false })
    expect(pt(HOLIDAY_2026.startsAt!, 'America/Los_Angeles')).toBe('11/1/2026, 00:00:00'); expect(pt(HOLIDAY_2026.endsAt!, 'America/Los_Angeles')).toBe('12/26/2026, 00:00:00')
    const at = (iso: string) => Date.parse(iso)
    expect(promotionActive(at('2026-11-01T06:59:59.999Z'))).toBe(false)            // 11:59:59.999 PM on Oct 31 Pacific
    expect(promotionActive(at('2026-11-01T07:00:00.000Z'))).toBe(true)             // Nov 1 12:00 AM Pacific
    expect(promotionActive(at('2026-12-26T07:59:59.999Z'))).toBe(true)             // Dec 25 11:59:59.999 PM Pacific
    expect(promotionActive(at('2026-12-26T08:00:00.000Z'))).toBe(false)            // Dec 26 12:00 AM Pacific: regular prices resume
    const mug = (iso: string) => allProducts(at(iso)).find(p => p.sku === 'GLOBAL-MUG-W')!
    expect(mug('2026-11-01T06:59:59.999Z').retailCents).toBe(1999); expect(mug('2026-11-01T07:00:00.000Z').retailCents).toBe(1699)
    expect(mug('2026-12-26T07:59:59.999Z').retailCents).toBe(1699); expect(mug('2026-12-26T08:00:00.000Z').retailCents).toBe(1999)
    for (const iso of ['2026-10-31T00:00:00Z', '2026-12-26T08:00:00Z', '2027-01-02T00:00:00Z'])
      for (const p of allProducts(at(iso)).filter(x => x.status === 'launch')) { expect(p.retailCents, p.sku).toBe(REGULAR[p.sku]); expect(p.pricing!.promotion, p.sku).toBeNull(); expect(p.pricing!.addOn, p.sku).toBeNull() }
    expect(addOnCardLines([{ sku: CARD_SKU, artworkId: 'A' }, { sku: 'GLOBAL-MUG-W', artworkId: 'A' }], at('2026-12-26T08:00:00Z')).size).toBe(0)       // no add-on once the window closes
    expect(addOnCardLines([{ sku: CARD_SKU, artworkId: 'A' }, { sku: 'GLOBAL-MUG-W', artworkId: 'A' }], at('2026-10-31T00:00:00Z')).size).toBe(0)       // nor before it opens
  })
  it('the catalog version changes with the price, so a stale cart line is rejected rather than charged a different amount', () => {
    const inside = catalogVersion(allProducts(NOW)), before = catalogVersion(allProducts(Date.parse('2026-01-01T00:00:00Z')))
    expect(inside).toBe(catalogVersion(allProducts(NOW)))
    try { HOLIDAY_2026.endsAt = '2026-06-01T00:00:00Z'; expect(catalogVersion(allProducts(NOW))).not.toBe(inside) } finally { HOLIDAY_2026.endsAt = '2026-12-26T08:00:00.000Z' }
    expect(before).not.toBe(inside)
  })
})

describe('what Codex reads', () => {
  it('the public catalog carries pricing on every priced product and null on the rest; it carries no cost, margin or supplier data', () => {
    const cat = catalogResponse()
    for (const p of cat.products) { if (p.retailCents === null) expect(p.pricing).toBeNull(); else expect(p.pricing).toMatchObject({ regularCents: expect.any(Number), priceCents: p.retailCents, savingsCents: expect.any(Number), savingsPercent: expect.any(Number) }) }
    const json = JSON.stringify(cat); for (const w of ['wholesale', 'prodigiCost', 'margin', 'contribution', 'stripeFee']) expect(json.toLowerCase()).not.toContain(w.toLowerCase())
    expect(cat.products.find(p => p.sku === 'GLOBAL-MUG-W')!.pricing).toEqual({ regularCents: 1999, priceCents: 1699, savingsCents: 300, savingsPercent: 15, promotion: { id: 'holiday-2026', label: 'Holiday 2026', headline: 'Up to 35% Off Personalized Art & Gifts' }, addOn: null })
    expect(cat.products.find(p => p.sku === CARD_SKU)!.pricing).toEqual({ regularCents: 799, priceCents: 799, savingsCents: 0, savingsPercent: 0, promotion: null, addOn: { priceCents: 599, savingsCents: 200, savingsPercent: 25, requires: 'same_artwork_companion' } })
  })
  it('the legacy Print Shop list gives the charged price and the regular price for each size', () => {
    const fam = printShopCatalog(2400, 2400).find(f => f.id === 'fine_art')!
    expect(fam.sizes.find(s => s.size === '12x12')).toMatchObject({ cents: 3520, regularCents: 4400, savingsPercent: 20 })
  })
})

describe('unit economics at the holiday price', () => {
  const stripe = (cents: number) => cents * 0.029 / 100 + 0.30
  const rows = skus.map(sku => {
    const price = HOLIDAY_2026_CENTS[sku] / 100, cost = COST[sku], fee = stripe(HOLIDAY_2026_CENTS[sku]), contribution = price - cost - fee - 4
    return { sku, price, cost, fee, contribution, margin: contribution / price }
  })
  it('every paper, canvas and framed SKU keeps at least 45% contribution after Prodigi cost, Stripe (2.9% + $0.30) and the $4 acquisition cost', () => {
    const exempt = ['GLOBAL-MUG-W', 'GLOBAL-GRE-MOH-7X5-BLA']
    const low = rows.filter(r => !exempt.includes(r.sku) && r.margin < 0.45).map(r => r.sku)
    expect(low).toEqual(BELOW_FLOOR)
    expect(rows.find(r => r.sku === 'GLOBAL-FAP-8X12')!.margin).toBeGreaterThanOrEqual(0.45)
  })
  it('the mug and the card (exempt from the floor) are still above zero contribution at every price they are sold at, including the card add-on', () => {
    for (const sku of ['GLOBAL-MUG-W', 'GLOBAL-GRE-MOH-7X5-BLA']) expect(rows.find(r => r.sku === sku)!.contribution, sku).toBeGreaterThan(0)
    const addOn = CARD_ADD_ON_CENTS / 100 - COST[CARD_SKU] - stripe(CARD_ADD_ON_CENTS)           // the add-on card inside a multi-item order carries no acquisition cost of its own
    expect(addOn).toBeGreaterThan(0)
  })
  it('the cost table covers all 50 SKUs and the sku-map has no SKU outside it', () => { expect(Object.keys(COST).sort()).toEqual([...skus].sort()); for (const f of Object.keys(SKU_MAP)) for (const e of Object.values(SKU_MAP[f as PrintFinish] ?? {})) expect(COST[e!.sku], e!.sku).toBeDefined() })
})

describe('the card add-on rule', () => {
  const card = { sku: CARD_SKU, artworkId: 'A' }, print = { sku: 'GLOBAL-FAP-8X8', artworkId: 'A' }
  it('needs another, non-card physical product made from the same approved artwork in the same order', () => {
    expect([...addOnCardLines([print, card], NOW)]).toEqual([1])
    expect([...addOnCardLines([card, { sku: 'GLOBAL-MUG-W', artworkId: 'A' }], NOW)]).toEqual([0])
    expect([...addOnCardLines([card], NOW)]).toEqual([])
    expect([...addOnCardLines([card, { ...card }], NOW)]).toEqual([])                                   // two cards are not companions of each other
    expect([...addOnCardLines([card, { ...print, artworkId: 'B' }], NOW)]).toEqual([])                  // another artwork
    expect([...addOnCardLines([{ ...card, artworkId: null }, { ...print, artworkId: null }], NOW)]).toEqual([])          // unknown identity never matches
  })
  it('outside the window there is no add-on', () => { try { HOLIDAY_2026.endsAt = '2026-06-01T00:00:00Z'; expect([...addOnCardLines([print, card], NOW)]).toEqual([]) } finally { HOLIDAY_2026.endsAt = '2026-12-26T08:00:00.000Z' } })
})

describe('shipping and Prodigi cost are outside this module', () => {
  it('pricing.ts imports nothing about Prodigi, shipping quotes or Stripe, and edits no sku-map price', () => {
    const src = fs.readFileSync(new URL('./pricing.ts', import.meta.url), 'utf8')
    expect(/from '\.\/(prodigi-client|stripe-client|sku-map)'/.test(src)).toBe(false)
  })
})
