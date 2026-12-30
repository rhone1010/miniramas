// lib/store/tests/creation-five-creation.test.ts
//
// Rev 16 primary acceptance scenario: five creations (3 Portraits + 1 Pet +
// 1 Action Shot) → one checkout → five independent jobs → individual reveals.
//
// Three test groups:
//
//   1. Pure-logic unit tests (selectTier, allocateDiscount, isQuoteExpired) —
//      no DB, deterministic.
//
//   2. Quote engine with mocked Supabase — verifies discount kill-switch
//      (active=false → 0 savings), server-authoritative amounts, and
//      largest-remainder allocation.
//
//   3. Batch fan-out with mocked Supabase — verifies that activateCreationBatch
//      reads a paid order, creates one job per basket line (idempotent), and
//      does not fan out jobs for unpaid orders.
//
// All DB calls are mocked. No real Supabase connection is required.
// Apply migration 050 before running live integration tests.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  selectTier,
  allocateDiscount,
  isQuoteExpired,
} from '@/lib/store/creation-quote'

// ── Supabase mock — single module-scope registration ─────────────────────────
//
// A single vi.mock at the top level (Vitest only hoists top-level calls
// correctly). The proxy delegates through _supabaseFrom, which each test sets
// before calling `await import(...)`. The delegate is live: every call to
// supabaseAdmin.from(table) dispatches through the CURRENT _supabaseFrom value.

let _supabaseFrom: (table: string) => any = () => ({})

vi.mock('@/lib/supabase', () => ({
  supabaseAdmin: {
    from: (table: string) => _supabaseFrom(table),
  },
}))

// internal-fetch is imported by creation-batch for kick-off fetch.
vi.mock('@/lib/store/internal-fetch', () => ({
  internalBaseUrl: () => 'http://localhost:3000',
  internalHeaders: () => ({}),
}))

// ── 1. Pure-logic unit tests ──────────────────────────────────────────────────

describe('selectTier', () => {
  const tiers = [
    { minimumEligibleLines: 1, discountBasisPoints: 0    },
    { minimumEligibleLines: 2, discountBasisPoints: 500  },
    { minimumEligibleLines: 3, discountBasisPoints: 1000 },
    { minimumEligibleLines: 5, discountBasisPoints: 1500 },
  ]

  it('returns tier-1 (0%) for 1 line', () => {
    expect(selectTier(tiers, 1).discountBasisPoints).toBe(0)
  })

  it('returns tier-2 (5%) for 2 lines', () => {
    expect(selectTier(tiers, 2).discountBasisPoints).toBe(500)
  })

  it('returns tier-3 (10%) for 3 and 4 lines', () => {
    expect(selectTier(tiers, 3).discountBasisPoints).toBe(1000)
    expect(selectTier(tiers, 4).discountBasisPoints).toBe(1000)
  })

  it('returns tier-4 (15%) for 5 lines — the five-creation scenario', () => {
    expect(selectTier(tiers, 5).discountBasisPoints).toBe(1500)
  })

  it('returns the highest qualifying tier for 10 lines', () => {
    expect(selectTier(tiers, 10).discountBasisPoints).toBe(1500)
  })
})

describe('allocateDiscount', () => {
  it('returns zero allocation when discount is zero', () => {
    const lines = [
      { id: 'a', grossMinor: 399 },
      { id: 'b', grossMinor: 399 },
    ]
    const alloc = allocateDiscount(lines, 0)
    expect(alloc.get('a')).toBe(0)
    expect(alloc.get('b')).toBe(0)
  })

  it('sums to exactly the total discount (no penny lost)', () => {
    // Five lines at $3.99 each, 15% = $2.99 discount (299 cents)
    const lines = [
      { id: 'line-1', grossMinor: 399 },
      { id: 'line-2', grossMinor: 399 },
      { id: 'line-3', grossMinor: 399 },
      { id: 'line-4', grossMinor: 399 },
      { id: 'line-5', grossMinor: 399 },
    ]
    const totalDiscount = Math.floor((5 * 399 * 1500) / 10000)  // 299 cents
    const alloc = allocateDiscount(lines, totalDiscount)
    const sumAllocated = [...alloc.values()].reduce((s, v) => s + v, 0)
    expect(sumAllocated).toBe(totalDiscount)
  })

  it('allocates equal shares when all lines have the same price', () => {
    // 5 × $3.99, discount = 299. Each gets floor(299/5)=59; 4 lines get +1 (60), 1 stays 59.
    const lines = Array.from({ length: 5 }, (_, i) => ({ id: `l${i}`, grossMinor: 399 }))
    const totalDiscount = 299
    const alloc = allocateDiscount(lines, totalDiscount)
    const values = [...alloc.values()].sort((a, b) => a - b)
    expect(values.filter(v => v === 60)).toHaveLength(4)
    expect(values.filter(v => v === 59)).toHaveLength(1)
  })

  it('tie-breaks by id ascending (deterministic)', () => {
    // Two equal lines; discount of 1 goes to the lexicographically smaller id.
    const lines = [
      { id: 'zzz', grossMinor: 100 },
      { id: 'aaa', grossMinor: 100 },
    ]
    const alloc = allocateDiscount(lines, 1)
    expect(alloc.get('aaa')).toBe(1)
    expect(alloc.get('zzz')).toBe(0)
  })
})

describe('isQuoteExpired', () => {
  it('returns false for a future expiry', () => {
    const quote = { expiresAt: new Date(Date.now() + 60_000).toISOString() } as any
    expect(isQuoteExpired(quote)).toBe(false)
  })

  it('returns true for a past expiry', () => {
    const quote = { expiresAt: new Date(Date.now() - 1).toISOString() } as any
    expect(isQuoteExpired(quote)).toBe(true)
  })
})

// ── 2. Quote engine (mocked Supabase) ────────────────────────────────────────

// Fixture: five basket lines — 3 Portraits + 1 Pet + 1 Action Shot.
// Each uses the same SKU price ($3.99 / 399 cents) for simplicity.
const FIXTURE_BASKET_ID = 'basket-fixture-001'
const FIXTURE_SKU_ID    = 'sku_single_399'

const FIXTURE_LINES = [
  { id: 'line-p1',  basketId: FIXTURE_BASKET_ID, cabinetId: 'portraits', effectId: 'fx_impressionist', variantId: null, digitalSkuId: FIXTURE_SKU_ID, configurationSnapshot: {}, configurationVersion: 1, scopedSourceRefs: [], sourceValidationState: 'valid' as const, sourceExpiresAt: null, quoteEligibility: 'eligible' as const, grossMinor: null, discountMinor: null, netMinor: null, addIntentIdempotencyKey: 'key-p1', createdAt: '2026-12-30T00:00:00Z' },
  { id: 'line-p2',  basketId: FIXTURE_BASKET_ID, cabinetId: 'portraits', effectId: 'fx_watercolor',    variantId: null, digitalSkuId: FIXTURE_SKU_ID, configurationSnapshot: {}, configurationVersion: 1, scopedSourceRefs: [], sourceValidationState: 'valid' as const, sourceExpiresAt: null, quoteEligibility: 'eligible' as const, grossMinor: null, discountMinor: null, netMinor: null, addIntentIdempotencyKey: 'key-p2', createdAt: '2026-12-30T00:00:00Z' },
  { id: 'line-p3',  basketId: FIXTURE_BASKET_ID, cabinetId: 'portraits', effectId: 'fx_oil',           variantId: null, digitalSkuId: FIXTURE_SKU_ID, configurationSnapshot: {}, configurationVersion: 1, scopedSourceRefs: [], sourceValidationState: 'valid' as const, sourceExpiresAt: null, quoteEligibility: 'eligible' as const, grossMinor: null, discountMinor: null, netMinor: null, addIntentIdempotencyKey: 'key-p3', createdAt: '2026-12-30T00:00:00Z' },
  { id: 'line-pet', basketId: FIXTURE_BASKET_ID, cabinetId: 'pets',      effectId: 'fx_hero',          variantId: null, digitalSkuId: FIXTURE_SKU_ID, configurationSnapshot: {}, configurationVersion: 1, scopedSourceRefs: [], sourceValidationState: 'valid' as const, sourceExpiresAt: null, quoteEligibility: 'eligible' as const, grossMinor: null, discountMinor: null, netMinor: null, addIntentIdempotencyKey: 'key-pet', createdAt: '2026-12-30T00:00:00Z' },
  { id: 'line-act', basketId: FIXTURE_BASKET_ID, cabinetId: 'action',    effectId: 'fx_dynamic',       variantId: null, digitalSkuId: FIXTURE_SKU_ID, configurationSnapshot: {}, configurationVersion: 1, scopedSourceRefs: [], sourceValidationState: 'valid' as const, sourceExpiresAt: null, quoteEligibility: 'eligible' as const, grossMinor: null, discountMinor: null, netMinor: null, addIntentIdempotencyKey: 'key-act', createdAt: '2026-12-30T00:00:00Z' },
]

describe('computeAndPersistQuote — five-creation fixture', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    _supabaseFrom = () => ({})
  })

  it('with active=false kill-switch: 0 savings, subtotal=5×399=1995, total=1995', async () => {
    // Point the shared mock at SKU + quotes tables for this test.
    _supabaseFrom = (table: string) => {
      if (table === 'skus') {
        return {
          select: () => ({
            in: () => Promise.resolve({
              data: [{ id: FIXTURE_SKU_ID, price_cents: 399, active: true }],
              error: null,
            }),
          }),
        }
      }
      if (table === 'creation_quotes') {
        return {
          insert: (row: any) => ({
            select: () => ({
              single: () => Promise.resolve({
                data: {
                  ...row,
                  id: 'quote-001',
                  basket_id: FIXTURE_BASKET_ID,
                  created_at: new Date().toISOString(),
                },
                error: null,
              }),
            }),
          }),
        }
      }
      return {}
    }

    const { computeAndPersistQuote } = await import('@/lib/store/creation-quote')
    const quote = await computeAndPersistQuote({
      basketId: FIXTURE_BASKET_ID,
      lines:    FIXTURE_LINES,
    })

    // Kill-switch is false → no discount.
    expect(quote.savingsMinor).toBe(0)
    expect(quote.discountBasisPoints).toBe(0)
    expect(quote.subtotalMinor).toBe(5 * 399)   // 1995
    expect(quote.totalMinor).toBe(1995)
    expect(quote.eligibleLineCount).toBe(5)
    expect(quote.lineAmounts).toHaveLength(5)

    // Every line net = gross (no discount applied).
    for (const la of quote.lineAmounts) {
      expect(la.grossMinor).toBe(399)
      expect(la.discountMinor).toBe(0)
      expect(la.netMinor).toBe(399)
    }
  })
})

// ── 3. Batch fan-out (mocked Supabase) ───────────────────────────────────────

describe('activateCreationBatch — five-creation fan-out', () => {
  // Reset module registry between tests so each test gets a fresh mock state.
  beforeEach(() => {
    vi.resetModules()
    vi.resetAllMocks()
    _supabaseFrom = () => ({})
  })

  it('creates exactly five job rows for a paid order', async () => {
    const ORDER_ID  = 'order-fixture-001'
    const BASKET_ID = 'basket-fixture-001'
    const OWNER_ID  = 'owner-fixture-001'
    const BATCH_ID  = 'batch-fixture-001'

    const insertedJobs: any[] = []

    _supabaseFrom = (table: string) => {
      switch (table) {
        case 'creation_orders':
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({
                  data: {
                    id: ORDER_ID,
                    owner_id:       OWNER_ID,
                    basket_id:      BASKET_ID,
                    payment_status: 'paid',
                    quote_snapshot: {},
                  },
                  error: null,
                }),
              }),
            }),
          }

        case 'creation_batches':
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: null, error: null }),
              }),
            }),
            insert: () => ({
              select: () => ({
                single: () => Promise.resolve({
                  data: { id: BATCH_ID, order_id: ORDER_ID, owner_id: OWNER_ID, logical_job_ids: [], created_at: new Date().toISOString() },
                  error: null,
                }),
              }),
            }),
            update: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
          }

        case 'creation_basket_lines':
          return {
            select: () => ({
              eq: () => ({
                order: () => Promise.resolve({
                  data: FIXTURE_LINES.map(l => ({
                    id:                     l.id,
                    cabinet_id:             l.cabinetId,
                    effect_id:              l.effectId,
                    variant_id:             null,
                    configuration_version:  1,
                    source_ref_snapshot:    [],
                    configuration_snapshot: {},
                  })),
                  error: null,
                }),
              }),
            }),
          }

        case 'creation_jobs':
          return {
            insert: (rows: any[]) => {
              insertedJobs.push(...rows)
              return Promise.resolve({ error: null })
            },
          }

        default:
          return {}
      }
    }

    const { activateCreationBatch } = await import('@/lib/store/creation-batch')
    const batch = await activateCreationBatch(ORDER_ID)

    expect(batch).not.toBeNull()
    expect(insertedJobs).toHaveLength(5)

    // Every job references the correct batch and has status 'queued'.
    for (const job of insertedJobs) {
      expect(job.batch_id).toBe(BATCH_ID)
      expect(job.status).toBe('queued')
      expect(job.attempts).toBe(0)
      expect(typeof job.id).toBe('string')
    }

    // Cabinets covered: 3 portraits + 1 pet + 1 action.
    const cabinets = insertedJobs.map(j => j.config_snapshot.cabinetId)
    expect(cabinets.filter(c => c === 'portraits')).toHaveLength(3)
    expect(cabinets.filter(c => c === 'pets')).toHaveLength(1)
    expect(cabinets.filter(c => c === 'action')).toHaveLength(1)
  })

  it('skips fan-out if order is not paid', async () => {
    const insertedJobs: any[] = []

    _supabaseFrom = (table: string) => {
      if (table === 'creation_orders') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({
                data: { id: 'order-002', owner_id: 'owner-002', basket_id: null, payment_status: 'pending', quote_snapshot: {} },
                error: null,
              }),
            }),
          }),
        }
      }
      if (table === 'creation_jobs') {
        return {
          insert: (rows: any[]) => { insertedJobs.push(...rows); return Promise.resolve({ error: null }) },
        }
      }
      return {}
    }

    const { activateCreationBatch } = await import('@/lib/store/creation-batch')
    const result = await activateCreationBatch('order-002')

    expect(result).toBeNull()
    expect(insertedJobs).toHaveLength(0)
  })

  it('is idempotent: returns existing batch without inserting new jobs', async () => {
    const insertedJobs: any[] = []
    const EXISTING_BATCH = {
      id: 'batch-existing', order_id: 'order-003', owner_id: 'owner-003',
      logical_job_ids: ['job-a', 'job-b'], notify_on_complete: false,
      created_at: '2026-12-30T00:00:00Z',
    }

    _supabaseFrom = (table: string) => {
      if (table === 'creation_orders') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({
                data: { id: 'order-003', owner_id: 'owner-003', basket_id: 'basket-003', payment_status: 'paid', quote_snapshot: {} },
                error: null,
              }),
            }),
          }),
        }
      }
      if (table === 'creation_batches') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({ data: EXISTING_BATCH, error: null }),
            }),
          }),
        }
      }
      if (table === 'creation_jobs') {
        return {
          insert: (rows: any[]) => { insertedJobs.push(...rows); return Promise.resolve({ error: null }) },
        }
      }
      return {}
    }

    const { activateCreationBatch } = await import('@/lib/store/creation-batch')
    const batch = await activateCreationBatch('order-003')

    expect(batch?.id).toBe('batch-existing')
    expect(insertedJobs).toHaveLength(0)  // no new jobs dispatched
  })
})
