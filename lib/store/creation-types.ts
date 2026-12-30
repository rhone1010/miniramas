// lib/store/creation-types.ts
//
// TypeScript types for the Rev 16 mixed-cabinet creation basket.
// Logical contract from 16-LITEN-Mixed-Creation-Contract.json.
//
// These are application-layer types (camelCase). DB rows are snake_case
// and are translated in each store module. This file contains no DB logic.
//
// STATUS: dev-only; not active in production until commercial approval.

// ── Draft selection (non-commercial, never persisted as a basket line) ──

export interface DraftSelection {
  visitRef:    string   // session/visit identifier
  cabinetId:   string   // 'portraits' | 'pets' | 'action' | …
  effectId:    string   // effect key within cabinet
  variantId:   string | null
  draftOptions: Record<string, unknown>
  sourceSetRef: string | null  // reference to pending source, not yet validated
}

// ── Basket ────────────────────────────────────────────────────────────────

export type BasketStatus = 'open' | 'checked_out' | 'paid' | 'expired'

export interface CreationBasket {
  id:          string
  ownerId:     string
  currency:    string
  status:      BasketStatus
  lines:       CreationBasketLine[]
  quote:       CreationQuote | null
  createdAt:   string
  updatedAt:   string
}

// ── Basket line ───────────────────────────────────────────────────────────

export type SourceValidationState = 'pending' | 'valid' | 'expired' | 'rejected'
export type QuoteEligibility      = 'eligible' | 'ineligible'

export interface CreationBasketLine {
  id:                       string
  basketId:                 string
  addIntentIdempotencyKey:  string    // client-generated; prevents double-add
  cabinetId:                string
  effectId:                 string
  variantId:                string | null
  digitalSkuId:             string
  configurationSnapshot:    Record<string, unknown>
  configurationVersion:     number
  scopedSourceRefs:         ScopedSourceRef[]
  sourceValidationState:    SourceValidationState
  sourceExpiresAt:          string | null
  quoteEligibility:         QuoteEligibility
  // Filled once a quote is computed:
  grossMinor:               number | null
  discountMinor:            number | null
  netMinor:                 number | null
  createdAt:                string
}

export interface ScopedSourceRef {
  slot:        number
  storageRef:  string   // scoped storage path — never raw URL or PII
  expiresAt:   string | null
}

// ── Quote ─────────────────────────────────────────────────────────────────
//
// Server-authoritative. Created/refreshed by the quote engine. Never
// modified by the client. Locks at checkout; if expired before payment,
// the checkout route must revalidate and present a changed total.

export interface CreationQuote {
  id:                  string
  basketId:            string
  pricingVersion:      number
  discountRuleVersion: number
  currency:            string
  eligibleLineCount:   number
  discountBasisPoints: number       // actual applied tier (0 if not active)
  subtotalMinor:       number       // sum of gross line prices
  savingsMinor:        number       // total discount amount
  taxMinor:            number       // 0 until tax integration authorized
  totalMinor:          number       // subtotal − savings + tax
  lineAmounts:         QuoteLineAmount[]
  expiresAt:           string
  createdAt:           string
}

export interface QuoteLineAmount {
  lineId:        string
  grossMinor:    number
  discountMinor: number    // largest-remainder allocation
  netMinor:      number
}

// ── Discount configuration (server-side, never client) ───────────────────
//
// All discount state lives here. UI may read the resulting quote fields;
// it must never compute or override discount amounts.
//
// `active` is the global kill-switch. Set false until commercial approval.
// `tiers` are the thresholds. `eligibleKind` is the creation kind that
// qualifies (ineligible lines still appear in the basket but don't count
// toward the tier).

export interface DiscountTier {
  minimumEligibleLines: number
  discountBasisPoints:  number    // 500 = 5%, 1000 = 10%, 1500 = 15%
}

export interface DiscountConfig {
  active:            boolean      // global kill-switch; false = no discount
  version:           number
  eligibleKind:      string       // 'initial_paid_digital_still_creation'
  tiers:             DiscountTier[]
  quoteExpiryMs:     number       // ms until a quote expires; default 15 min
  maxLinesPerBasket: number
}

// ── Paid order ────────────────────────────────────────────────────────────

export type OrderPaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded'

export interface CreationOrder {
  id:               string
  ownerId:          string
  basketId:         string | null
  quoteSnapshot:    CreationQuote
  stripeSessionId:  string
  stripeChargeId:   string | null
  paymentStatus:    OrderPaymentStatus
  paidAt:           string | null
  createdAt:        string
}

// ── Creation batch ────────────────────────────────────────────────────────
//
// Derives counts from child jobs — never an invented estimate.

export interface CreationBatch {
  id:                   string
  orderId:              string
  ownerId:              string
  submittedAt:          string | null
  logicalJobIds:        string[]
  notifyOnComplete:     boolean
  createdAt:            string
}

export interface BatchCounts {
  total:          number
  queued:         number
  creating:       number   // includes 'retrying'
  ready:          number   // includes both revealed and unrevealed
  unrevealedReady: number
  failed:         number
  canceled:       number
}

// ── Creation job ──────────────────────────────────────────────────────────
//
// One logical job per paid basket line. Retries/provider passes do NOT
// create additional jobs — they update the same row.

export type JobStatus = 'queued' | 'creating' | 'retrying' | 'ready' | 'failed' | 'canceled' | 'refunded'

export interface CreationJob {
  id:                       string
  batchId:                  string
  orderLineId:              string
  generationIntentVersion:  number
  configSnapshot:           JobConfigSnapshot
  status:                   JobStatus
  outputRef:                string | null
  recoveryStatus:           string | null
  attempts:                 number
  createdAt:                string
  updatedAt:                string
}

export interface JobConfigSnapshot {
  cabinetId:        string
  effectId:         string
  variantId:        string | null
  configVersion:    number
  sourceRefs:       ScopedSourceRef[]
  // Add any additional generation parameters here as cabinets are onboarded
}

// ── Treasure ──────────────────────────────────────────────────────────────
//
// Reveal state is independent of render state and billing. `revealedAt`
// null means not yet revealed; non-null means the customer has seen it.

export type TreasureAccessState = 'active' | 'expired' | 'refunded'

export interface CreationTreasure {
  id:              string
  ownerId:         string
  jobId:           string
  orderLineId:     string
  cabinetId:       string
  assetRef:        string
  nativeAspectRatio: string
  readyAt:         string
  revealedAt:      string | null
  accessState:     TreasureAccessState
  createdAt:       string
}

// ── My Treasures batch summary ────────────────────────────────────────────
//
// Aggregated view for the "Your new treasures" section.

export interface BatchSummary {
  batch:    CreationBatch
  counts:   BatchCounts
  jobs:     BatchJobSummary[]
}

export interface BatchJobSummary {
  jobId:        string
  orderLineId:  string
  cabinetId:    string
  effectId:     string
  variantId:    string | null
  status:       JobStatus
  assetRef:     string | null   // non-null only when status === 'ready'
  nativeAspect: string | null
  revealedAt:   string | null
}
