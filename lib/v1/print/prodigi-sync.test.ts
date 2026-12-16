// lib/v1/print/prodigi-sync.test.ts
//
// Tests for syncProdigiOrder and reconcileOutstandingOrders.
// All Prodigi API calls and DB writes are mocked — no real API calls are made.

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Mocks ────────────────────────────────────────────────────────────────────

const state = vi.hoisted(() => ({
  order:          null as Record<string, unknown> | null,
  prodigiOrders:  new Map<string, Record<string, unknown>>(),
  updates:        [] as Array<Record<string, unknown>>,
  emails:         [] as Array<{ to: string; eventKey: string; kind: string }>,
  updateShipping: null as ((...a: unknown[]) => Promise<void>) | null,
}))

vi.mock('@/lib/v1/print/prodigi-client', () => ({
  getOrder: vi.fn(async (id: string) => {
    const o = state.prodigiOrders.get(id)
    if (!o) throw new Error('prodigi_order_not_found')
    return { order: o }
  }),
}))

vi.mock('@/lib/v1/print/db', () => ({
  getPrintOrderByProdigiId: vi.fn(async () => state.order),
  updateShipping: vi.fn(async (input: unknown) => {
    state.updates.push(input as Record<string, unknown>)
  }),
}))

vi.mock('@/lib/v1/print/order-email', () => ({
  deliverPrintEmail: vi.fn(async (_o: unknown, kind: string, eventKey: string, to: string) => {
    state.emails.push({ to, eventKey, kind })
  }),
}))

vi.mock('@/lib/supabase', () => ({
  supabaseAdmin: {
    from: () => ({
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      select: () => ({
        in: () => ({
          not: () => ({
            or: () => ({
              order: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }),
            }),
          }),
        }),
      }),
    }),
  },
}))

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeOrder(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id:                   'order-uuid',
    stripe_session_id:    'sess_test',
    prodigi_order_id:     'ord_test',
    prodigi_merchant_ref: 'mr-test',
    status:               'placed',
    customer_email:       'customer@example.test',
    retail_total_cents:   3000,
    retail_subtotal_cents: 2000,
    retail_shipping_cents: 1000,
    items:                [],
    shipping_address:     { name: 'Test', line1: '1 St', city: 'London', postcode: 'SW1', countryCode: 'GB' },
    paid_at:              '2026-12-01',
    ...overrides,
  }
}

function makeProdigiOrder(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id:       'ord_test',
    created:  '2026-12-01T12:00:00Z',
    status: {
      stage:  'InProgress',
      issues: [],
      details: {
        downloadAssets:             'Complete',
        printReadyAssetsPrepared:   'Complete',
        allocateProductionLocation: 'NotStarted',
        inProduction:               'NotStarted',
        shipping:                   'NotStarted',
      },
    },
    shipments: [],
    ...overrides,
  }
}

// ── Tests ────────────────────────────────────────────────────────────────────

import { syncProdigiOrder } from './prodigi-sync'
import { extractOrderId } from '../../../app/api/v1/print/callback/route'

beforeEach(() => {
  state.order         = null
  state.updates       = []
  state.emails        = []
  state.prodigiOrders.clear()
})

describe('syncProdigiOrder', () => {
  it('returns not_found when no local order matches', async () => {
    state.prodigiOrders.set('ord_test', makeProdigiOrder())
    const result = await syncProdigiOrder('ord_test')
    expect(result.outcome).toBe('not_found')
    expect(state.updates).toHaveLength(0)
  })

  it('returns unchanged when order is placed but production not yet started', async () => {
    state.order = makeOrder()
    state.prodigiOrders.set('ord_test', makeProdigiOrder())
    const result = await syncProdigiOrder('ord_test')
    expect(result.outcome).toBe('unchanged')
    expect(state.updates).toHaveLength(0)
  })

  it('transitions placed → in_production when allocateProductionLocation = Complete', async () => {
    state.order = makeOrder()
    state.prodigiOrders.set('ord_test', makeProdigiOrder({
      status: {
        stage: 'InProgress', issues: [],
        details: {
          downloadAssets: 'Complete', printReadyAssetsPrepared: 'Complete',
          allocateProductionLocation: 'Complete',
          inProduction: 'NotStarted', shipping: 'NotStarted',
        },
      },
    }))
    const result = await syncProdigiOrder('ord_test')
    expect(result.outcome).toBe('updated')
    expect((result as { status: string }).status).toBe('in_production')
    expect(state.updates[0]).toMatchObject({ status: 'in_production' })
  })

  it('transitions placed → shipped when a shipment has a tracking number', async () => {
    state.order = makeOrder()
    state.prodigiOrders.set('ord_test', makeProdigiOrder({
      status: { stage: 'InProgress', issues: [], details: {
        downloadAssets: 'Complete', printReadyAssetsPrepared: 'Complete',
        allocateProductionLocation: 'Complete', inProduction: 'Complete', shipping: 'Complete',
      }},
      shipments: [{
        id: 'ship_1', carrier: { name: 'UPS', service: 'Ground' },
        tracking: { number: '1Z999', url: 'https://ups.com/track/1Z999' },
        dispatchDate: '2026-12-02T10:00:00Z', status: 'Dispatched', items: [],
      }],
    }))
    const result = await syncProdigiOrder('ord_test')
    expect(result.outcome).toBe('updated')
    expect((result as { status: string }).status).toBe('shipped')
    expect(state.updates[0]).toMatchObject({
      status:        'shipped',
      carrier:       'UPS Ground',
      trackingNumber: '1Z999',
      trackingUrl:   'https://ups.com/track/1Z999',
    })
  })

  it('transitions placed → shipped on stage Complete even without tracking', async () => {
    state.order = makeOrder()
    state.prodigiOrders.set('ord_test', makeProdigiOrder({
      status: { stage: 'Complete', issues: [], details: {} },
      shipments: [],
    }))
    const result = await syncProdigiOrder('ord_test')
    expect(result.outcome).toBe('updated')
    expect((result as { status: string }).status).toBe('shipped')
    expect(state.updates[0].trackingNumber).toBeUndefined()
  })

  it('handles Cancelled and notifies admin', async () => {
    state.order = makeOrder()
    vi.stubEnv('SUPPORT_TO_EMAIL', 'studio@example.test')
    state.prodigiOrders.set('ord_test', makeProdigiOrder({
      status: { stage: 'Cancelled', issues: [{ description: 'Out of stock' }], details: {} },
    }))
    const result = await syncProdigiOrder('ord_test')
    expect((result as { status: string }).status).toBe('cancelled')
    const adminEmail = state.emails.find(e => e.kind === 'studio')
    expect(adminEmail).toBeDefined()
    expect(adminEmail!.eventKey).toContain('prodigi_cancelled')
  })

  it('is idempotent — calling twice with same state changes nothing the second time', async () => {
    // First call: transitions to in_production
    state.order = makeOrder()
    const prodigiO = makeProdigiOrder({
      status: { stage: 'InProgress', issues: [], details: {
        downloadAssets: 'Complete', printReadyAssetsPrepared: 'Complete',
        allocateProductionLocation: 'Complete', inProduction: 'NotStarted', shipping: 'NotStarted',
      }},
    })
    state.prodigiOrders.set('ord_test', prodigiO)
    await syncProdigiOrder('ord_test')
    expect(state.updates).toHaveLength(1)

    // Second call: order is now in_production; same Prodigi state → no change.
    state.order = makeOrder({ status: 'in_production' })
    state.updates = []
    const result = await syncProdigiOrder('ord_test')
    expect(result.outcome).toBe('unchanged')
    expect(state.updates).toHaveLength(0)
  })

  it('ignores in_production → in_production transitions (order already there)', async () => {
    state.order = makeOrder({ status: 'in_production' })
    state.prodigiOrders.set('ord_test', makeProdigiOrder({
      status: { stage: 'InProgress', issues: [], details: {
        allocateProductionLocation: 'Complete', inProduction: 'InProgress',
        downloadAssets: 'Complete', printReadyAssetsPrepared: 'Complete', shipping: 'NotStarted',
      }},
    }))
    const result = await syncProdigiOrder('ord_test')
    expect(result.outcome).toBe('unchanged')
  })

  it('does not update a shipped order from an InProgress callback', async () => {
    state.order = makeOrder({ status: 'shipped', tracking_number: '1Z999' })
    state.prodigiOrders.set('ord_test', makeProdigiOrder({
      status: { stage: 'InProgress', issues: [], details: {
        allocateProductionLocation: 'Complete', inProduction: 'Complete',
        downloadAssets: 'Complete', printReadyAssetsPrepared: 'Complete', shipping: 'NotStarted',
      }},
    }))
    const result = await syncProdigiOrder('ord_test')
    expect(result.outcome).toBe('unchanged')
    expect(state.updates).toHaveLength(0)
  })

  it('returns error when getOrder throws', async () => {
    // No entry in prodigiOrders → mock throws
    state.order = makeOrder()
    const result = await syncProdigiOrder('ord_nonexistent')
    expect(result.outcome).toBe('error')
  })
})

describe('extractOrderId', () => {
  it.each([
    ['CloudEvents subject',  { subject: 'ord_abc' }],
    ['data.order.id',        { data: { order: { id: 'ord_abc' } } }],
    ['data.orderId',         { data: { orderId: 'ord_abc' } }],
    ['top-level orderId',    { orderId: 'ord_abc' }],
    ['order.id',             { order: { id: 'ord_abc' } }],
  ])('extracts from %s', (_, body) => {
    expect(extractOrderId(body)).toBe('ord_abc')
  })

  it.each([
    null, undefined, '', {}, { subject: 'cs_stripe' },
    { data: { order: { id: 'not_an_order' } } },
  ])('returns null for unrecognised payload %j', body => {
    expect(extractOrderId(body)).toBeNull()
  })
})
