// lib/store/creation-quote.ts
//
// Server-authoritative quote engine for the Rev 16 mixed-cabinet basket.
//
// DISCOUNT STATUS: not commercially approved. The DiscountConfig below
// defaults to `active: false`, which produces 0% discount for all tiers.
// Replace with a DB-driven config loader (see getDiscountConfig) before
// enabling discounts in production.
//
// Algorithm:
//   1. Fetch gross price for each eligible basket line from SKU table.
//   2. Determine applicable tier from eligible line count.
//   3. Apply discount to eligible subtotal using integer basis points.
//   4. Allocate discount across eligible lines using largest-remainder
//      method with stable ID tie-break.
//   5. Persist the quote row; return the structured QuoteResult.
//
// The quote expires after `config.quoteExpiryMs`. If the quote is older
// than that at checkout, the checkout route must revalidate.

import { supabaseAdmin }  from '@/lib/supabase'
import type {
  DiscountConfig,
  DiscountTier,
  CreationQuote,
  QuoteLineAmount,
  CreationBasketLine,
} from './creation-types'

// ── Default discount configuration (not commercially approved) ────────────
//
// To activate discounts: set `active: true` and confirm that `tiers`
// match the commercially approved schedule. Must be authorized before
// any real customer is charged under a discounted quote.

const DEFAULT_DISCOUNT_CONFIG: DiscountConfig = {
  active:            false,            // <<< kill-switch; keep false until approved
  version:           1,
  eligibleKind:      'initial_paid_digital_still_creation',
  tiers: [
    { minimumEligibleLines: 1, discountBasisPoints: 0    },
    { minimumEligibleLines: 2, discountBasisPoints: 500  },  // 5%
    { minimumEligibleLines: 3, discountBasisPoints: 1000 },  // 10%
    { minimumEligibleLines: 5, discountBasisPoints: 1500 },  // 15%
  ],
  quoteExpiryMs:     15 * 60 * 1000,  // 15 minutes
  maxLinesPerBasket: 20,
}

// Replace with a DB-backed loader when DB-driven config is wired.
export async function getDiscountConfig(): Promise<DiscountConfig> {
  return DEFAULT_DISCOUNT_CONFIG
}

// ── Tier selection ─────────────────────────────────────────────────────────

export function selectTier(tiers: DiscountTier[], eligibleCount: number): DiscountTier {
  // Tiers are ordered ascending; find the highest threshold the count meets.
  let selected = tiers[0]
  for (const tier of tiers) {
    if (eligibleCount >= tier.minimumEligibleLines) {
      selected = tier
    }
  }
  return selected
}

// ── Largest-remainder discount allocation ──────────────────────────────────
//
// Distributes `totalDiscountMinor` across `lines` proportionally to their
// gross price. Rounding uses largest-remainder to guarantee sum = target.
// Tie-breaks by stable string comparison of lineId.

export function allocateDiscount(
  lines:              { id: string; grossMinor: number }[],
  totalDiscountMinor: number,
): Map<string, number> {
  if (totalDiscountMinor <= 0 || lines.length === 0) {
    return new Map(lines.map((l) => [l.id, 0]))
  }

  const subtotal = lines.reduce((s, l) => s + l.grossMinor, 0)
  if (subtotal === 0) return new Map(lines.map((l) => [l.id, 0]))

  // Exact (fractional) share per line.
  const exact = lines.map((l) => ({
    id:    l.id,
    exact: (l.grossMinor / subtotal) * totalDiscountMinor,
  }))

  // Floor each share; track remainders.
  const floors = exact.map((e) => ({ id: e.id, floor: Math.floor(e.exact), rem: e.exact - Math.floor(e.exact) }))
  const sumFloors = floors.reduce((s, f) => s + f.floor, 0)
  let remaining = totalDiscountMinor - sumFloors

  // Sort by remainder descending, tie-break by id ascending.
  floors.sort((a, b) => b.rem - a.rem || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

  const result = new Map<string, number>()
  for (let i = 0; i < floors.length; i++) {
    result.set(floors[i].id, floors[i].floor + (i < remaining ? 1 : 0))
  }
  return result
}

// ── computeQuote ──────────────────────────────────────────────────────────
//
// Computes a quote for the given basket lines and persists it.
// Fetches gross prices from the SKU table (server-authoritative).
// Lines with `quoteEligibility !== 'eligible'` are priced at gross but
// excluded from the discount count.
//
// Returns the persisted CreationQuote.

export async function computeAndPersistQuote(args: {
  basketId: string
  lines:    CreationBasketLine[]
  config?:  DiscountConfig
}): Promise<CreationQuote> {
  const config = args.config ?? (await getDiscountConfig())

  if (args.lines.length === 0) {
    throw new Error('quote_requires_at_least_one_line')
  }

  // ── Fetch SKU prices ──────────────────────────────────────────────────
  const skuIds = [...new Set(args.lines.map((l) => l.digitalSkuId))]
  const { data: skuRows, error: skuErr } = await supabaseAdmin
    .from('skus')
    .select('id, price_cents, active')
    .in('id', skuIds)
  if (skuErr) throw new Error(`quote_sku_lookup_failed: ${skuErr.message}`)

  const skuPriceMap = new Map<string, number>()
  for (const row of skuRows ?? []) {
    if (!row.active) throw new Error(`quote_sku_inactive: ${row.id}`)
    skuPriceMap.set(row.id, row.price_cents)
  }

  // ── Build gross amounts ───────────────────────────────────────────────
  const eligibleLines: { id: string; grossMinor: number }[] = []
  const allLineAmounts: { id: string; grossMinor: number; eligible: boolean }[] = []

  for (const line of args.lines) {
    const price = skuPriceMap.get(line.digitalSkuId)
    if (price === undefined) throw new Error(`quote_sku_not_found: ${line.digitalSkuId}`)
    const isEligible = line.quoteEligibility === 'eligible'
    allLineAmounts.push({ id: line.id, grossMinor: price, eligible: isEligible })
    if (isEligible) eligibleLines.push({ id: line.id, grossMinor: price })
  }

  // ── Determine discount tier ───────────────────────────────────────────
  const eligibleCount = eligibleLines.length
  const tier = config.active
    ? selectTier(config.tiers, eligibleCount)
    : { minimumEligibleLines: 1, discountBasisPoints: 0 }

  const eligibleSubtotal = eligibleLines.reduce((s, l) => s + l.grossMinor, 0)
  // Basis-point arithmetic: (subtotal × bps) / 10000, integer division.
  const savingsMinor = config.active
    ? Math.floor((eligibleSubtotal * tier.discountBasisPoints) / 10000)
    : 0

  // ── Allocate discount across eligible lines ───────────────────────────
  const discountAlloc = allocateDiscount(eligibleLines, savingsMinor)

  // ── Build QuoteLineAmount array ───────────────────────────────────────
  const lineAmounts: QuoteLineAmount[] = allLineAmounts.map(({ id, grossMinor, eligible }) => {
    const discountMinor = eligible ? (discountAlloc.get(id) ?? 0) : 0
    return { lineId: id, grossMinor, discountMinor, netMinor: grossMinor - discountMinor }
  })

  const subtotalMinor = allLineAmounts.reduce((s, l) => s + l.grossMinor, 0)
  const taxMinor      = 0  // Tax integration not yet authorized.
  const totalMinor    = subtotalMinor - savingsMinor + taxMinor

  // ── Persist the quote ─────────────────────────────────────────────────
  const expiresAt = new Date(Date.now() + config.quoteExpiryMs).toISOString()

  const { data: row, error: insertErr } = await supabaseAdmin
    .from('creation_quotes')
    .insert({
      basket_id:            args.basketId,
      pricing_version:      config.version,
      discount_rule_version: config.version,
      currency:             'USD',
      eligible_line_count:  eligibleCount,
      discount_basis_points: tier.discountBasisPoints,
      subtotal_minor:       subtotalMinor,
      savings_minor:        savingsMinor,
      tax_minor:            taxMinor,
      total_minor:          totalMinor,
      line_amounts:         lineAmounts,
      expires_at:           expiresAt,
    })
    .select()
    .single()
  if (insertErr) throw new Error(`quote_insert_failed: ${insertErr.message}`)

  return dbRowToQuote(row)
}

// ── Quote validation ──────────────────────────────────────────────────────

export function isQuoteExpired(quote: CreationQuote): boolean {
  return new Date(quote.expiresAt) < new Date()
}

// ── DB row translator ─────────────────────────────────────────────────────

function dbRowToQuote(row: any): CreationQuote {
  return {
    id:                  row.id,
    basketId:            row.basket_id,
    pricingVersion:      row.pricing_version,
    discountRuleVersion: row.discount_rule_version,
    currency:            row.currency,
    eligibleLineCount:   row.eligible_line_count,
    discountBasisPoints: row.discount_basis_points,
    subtotalMinor:       row.subtotal_minor,
    savingsMinor:        row.savings_minor,
    taxMinor:            row.tax_minor,
    totalMinor:          row.total_minor,
    lineAmounts:         row.line_amounts as QuoteLineAmount[],
    expiresAt:           row.expires_at,
    createdAt:           row.created_at,
  }
}
