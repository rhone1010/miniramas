// lib/store/creation-basket.ts
//
// Mixed-cabinet creation basket management for Rev 16.
//
// A CreationBasket is a cross-cabinet collection of configured digital
// creation requests. It is NOT an entitlement, NOT a rendered result.
// No generation is triggered here — only after verified payment via the
// webhook handler calling activateCreationBatch.
//
// Key invariants enforced here:
//   • A line's idempotency key prevents silent double-add.
//   • Source references are stored scoped — no raw URLs or PII.
//   • SKU must be active and of an eligible kind.
//   • Basket must be 'open' to add/remove/quote — not checked_out or paid.
//   • Client cannot set prices, eligibility, or validation states.

import { supabaseAdmin }         from '@/lib/supabase'
import { getSku }                from './skus'
import { computeAndPersistQuote, isQuoteExpired } from './creation-quote'
import type {
  CreationBasket,
  CreationBasketLine,
  ScopedSourceRef,
  SourceValidationState,
  QuoteEligibility,
} from './creation-types'
import crypto from 'crypto'

// SKU kinds that may appear as basket lines.
// 'basket' (Discovery Collections) is excluded — that's a separate model.
const ELIGIBLE_SKU_KINDS = new Set(['single'])

// ── createCreationBasket ───────────────────────────────────────────────────

export async function createCreationBasket(ownerId: string): Promise<CreationBasket> {
  if (!ownerId) throw new Error('creation_basket_requires_owner')

  const { data: row, error } = await supabaseAdmin
    .from('creation_baskets')
    .insert({ owner_id: ownerId, currency: 'USD', status: 'open' })
    .select()
    .single()
  if (error) throw new Error(`creation_basket_insert_failed: ${error.message}`)

  return { ...dbRowToBasket(row), lines: [], quote: null }
}

// ── addBasketLine ──────────────────────────────────────────────────────────
//
// Adds a configured creation request to an open basket.
// If a line with the same idempotency key already exists, returns that
// line without inserting a duplicate (safe to retry on network errors).

export async function addBasketLine(args: {
  basketId:                string
  ownerId:                 string
  addIntentIdempotencyKey: string
  cabinetId:               string
  effectId:                string
  variantId:               string | null
  digitalSkuId:            string
  configurationSnapshot:   Record<string, unknown>
  scopedSourceRefs:        ScopedSourceRef[]
  sourceValidationState:   SourceValidationState
  sourceExpiresAt:         string | null
}): Promise<CreationBasketLine> {
  // ── Guard: basket must exist and be open ──────────────────────────────
  const basket = await getBasketRow(args.basketId, args.ownerId)
  if (!basket) throw new Error(`creation_basket_not_found: ${args.basketId}`)
  if (basket.status !== 'open') {
    throw new Error(`creation_basket_not_open: ${basket.status}`)
  }

  // ── Guard: SKU must be active and eligible ────────────────────────────
  const sku = await getSku(args.digitalSkuId)
  if (!sku) throw new Error(`creation_basket_sku_not_found: ${args.digitalSkuId}`)
  if (!sku.active) throw new Error(`creation_basket_sku_inactive: ${args.digitalSkuId}`)
  if (!ELIGIBLE_SKU_KINDS.has(sku.kind)) {
    throw new Error(`creation_basket_sku_kind_ineligible: ${sku.kind}`)
  }

  // ── Idempotency check ─────────────────────────────────────────────────
  const { data: existing } = await supabaseAdmin
    .from('creation_basket_lines')
    .select('*')
    .eq('basket_id', args.basketId)
    .eq('add_intent_idempotency_key', args.addIntentIdempotencyKey)
    .maybeSingle()
  if (existing) return dbRowToLine(existing)

  // ── Max basket size guard ─────────────────────────────────────────────
  const { count, error: countErr } = await supabaseAdmin
    .from('creation_basket_lines')
    .select('id', { count: 'exact', head: true })
    .eq('basket_id', args.basketId)
  if (countErr) throw new Error(`creation_basket_line_count_failed: ${countErr.message}`)
  if ((count ?? 0) >= 20) throw new Error('creation_basket_line_limit_exceeded')

  // ── Insert ────────────────────────────────────────────────────────────
  const { data: row, error } = await supabaseAdmin
    .from('creation_basket_lines')
    .insert({
      basket_id:                     args.basketId,
      add_intent_idempotency_key:    args.addIntentIdempotencyKey,
      cabinet_id:                    args.cabinetId,
      effect_id:                     args.effectId,
      variant_id:                    args.variantId ?? null,
      digital_sku_id:                args.digitalSkuId,
      configuration_snapshot:        args.configurationSnapshot,
      configuration_version:         1,
      source_ref_snapshot:           args.scopedSourceRefs,
      source_validation_state:       args.sourceValidationState,
      source_expires_at:             args.sourceExpiresAt ?? null,
      quote_eligibility:             'eligible',
    })
    .select()
    .single()
  if (error) throw new Error(`creation_basket_line_insert_failed: ${error.message}`)

  // Invalidate any existing quote — basket contents changed.
  await invalidateBasketQuotes(args.basketId)

  return dbRowToLine(row)
}

// ── removeBasketLine ───────────────────────────────────────────────────────

export async function removeBasketLine(args: {
  lineId:   string
  basketId: string
  ownerId:  string
}): Promise<void> {
  const basket = await getBasketRow(args.basketId, args.ownerId)
  if (!basket) throw new Error(`creation_basket_not_found: ${args.basketId}`)
  if (basket.status !== 'open') {
    throw new Error(`creation_basket_not_open: ${basket.status}`)
  }

  const { error } = await supabaseAdmin
    .from('creation_basket_lines')
    .delete()
    .eq('id', args.lineId)
    .eq('basket_id', args.basketId)
  if (error) throw new Error(`creation_basket_line_delete_failed: ${error.message}`)

  await invalidateBasketQuotes(args.basketId)
}

// ── getBasketWithQuote ─────────────────────────────────────────────────────
//
// Returns the basket with current lines. If a valid non-expired quote
// exists, attaches it. Otherwise, computes a fresh quote.

export async function getBasketWithQuote(args: {
  basketId: string
  ownerId:  string
}): Promise<CreationBasket> {
  const basketRow = await getBasketRow(args.basketId, args.ownerId)
  if (!basketRow) throw new Error(`creation_basket_not_found: ${args.basketId}`)

  const { data: lineRows, error: linesErr } = await supabaseAdmin
    .from('creation_basket_lines')
    .select('*')
    .eq('basket_id', args.basketId)
    .order('created_at', { ascending: true })
  if (linesErr) throw new Error(`creation_basket_lines_read_failed: ${linesErr.message}`)

  const lines = (lineRows ?? []).map(dbRowToLine)

  // Try to find a fresh quote.
  let quote = null
  const { data: quoteRow } = await supabaseAdmin
    .from('creation_quotes')
    .select('*')
    .eq('basket_id', args.basketId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (quoteRow) {
    const candidate = dbRowToQuote(quoteRow)
    if (!isQuoteExpired(candidate)) {
      quote = candidate
    }
  }

  if (!quote && lines.length > 0) {
    quote = await computeAndPersistQuote({ basketId: args.basketId, lines })
  }

  return { ...dbRowToBasket(basketRow), lines, quote }
}

// ── markBasketCheckedOut ───────────────────────────────────────────────────
//
// Called by the checkout route immediately before creating the Stripe
// session. Flips status to 'checked_out' so a second concurrent checkout
// attempt sees the basket is not open and fails gracefully.

export async function markBasketCheckedOut(basketId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('creation_baskets')
    .update({ status: 'checked_out', updated_at: new Date().toISOString() })
    .eq('id', basketId)
    .eq('status', 'open')
  if (error) throw new Error(`creation_basket_checkout_flip_failed: ${error.message}`)
}

// ── markBasketPaid ─────────────────────────────────────────────────────────
//
// Called by the webhook handler after confirmed payment.

export async function markBasketPaid(basketId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('creation_baskets')
    .update({ status: 'paid', updated_at: new Date().toISOString() })
    .eq('id', basketId)
  if (error) throw new Error(`creation_basket_paid_flip_failed: ${error.message}`)
}

// ── Helpers ────────────────────────────────────────────────────────────────

async function getBasketRow(basketId: string, ownerId: string): Promise<any | null> {
  const { data, error } = await supabaseAdmin
    .from('creation_baskets')
    .select('*')
    .eq('id', basketId)
    .eq('owner_id', ownerId)
    .maybeSingle()
  if (error) throw new Error(`creation_basket_read_failed: ${error.message}`)
  return data
}

async function invalidateBasketQuotes(basketId: string): Promise<void> {
  // Expire all existing quotes for this basket by setting expires_at to now.
  // The quote engine will create a fresh one on next read.
  await supabaseAdmin
    .from('creation_quotes')
    .update({ expires_at: new Date().toISOString() })
    .eq('basket_id', basketId)
    .gte('expires_at', new Date().toISOString())
}

// ── DB row translators ─────────────────────────────────────────────────────

function dbRowToBasket(row: any): Omit<CreationBasket, 'lines' | 'quote'> {
  return {
    id:        row.id,
    ownerId:   row.owner_id,
    currency:  row.currency,
    status:    row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function dbRowToLine(row: any): CreationBasketLine {
  return {
    id:                       row.id,
    basketId:                 row.basket_id,
    addIntentIdempotencyKey:  row.add_intent_idempotency_key,
    cabinetId:                row.cabinet_id,
    effectId:                 row.effect_id,
    variantId:                row.variant_id ?? null,
    digitalSkuId:             row.digital_sku_id,
    configurationSnapshot:    row.configuration_snapshot ?? {},
    configurationVersion:     row.configuration_version ?? 1,
    scopedSourceRefs:         (row.source_ref_snapshot ?? []) as ScopedSourceRef[],
    sourceValidationState:    row.source_validation_state as SourceValidationState,
    sourceExpiresAt:          row.source_expires_at ?? null,
    quoteEligibility:         (row.quote_eligibility ?? 'eligible') as QuoteEligibility,
    grossMinor:               row.gross_minor ?? null,
    discountMinor:            row.discount_minor ?? null,
    netMinor:                 row.net_minor ?? null,
    createdAt:                row.created_at,
  }
}

function dbRowToQuote(row: any) {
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
    lineAmounts:         row.line_amounts,
    expiresAt:           row.expires_at,
    createdAt:           row.created_at,
  }
}
