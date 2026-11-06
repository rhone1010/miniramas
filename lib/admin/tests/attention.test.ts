// "Needs attention": what counts as a customer-impacting incident, and what must NOT.
import { describe, it, expect } from 'vitest'
import { buildAttention, formatAge, incidentsForCustomer, funnelAvailability, THRESHOLDS, type Incident } from '../attention'
import type { AttentionEvidence, Fulfilment, Health } from '../panel-types'

const NOW = new Date('2026-11-06T12:00:00Z')
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString()
const H = 60, D = 24 * 60

const evidence = (o: Partial<AttentionEvidence> = {}): AttentionEvidence => ({
  generated_at: NOW.toISOString(), blocks: { orders: 'ok', purchases: 'ok', gift: 'ok', assets: 'ok', tracking: 'ok' },
  orders: [], purchases: [], gift: [], assets: [], tracked: {}, ...o,
})
const order = (o: Partial<AttentionEvidence['orders'][number]> = {}): AttentionEvidence['orders'][number] => ({
  id: 'ord-0000-aaaa', status: 'error', created_at: ago(600), paid_at: ago(500), placed_at: null, shipped_at: null, updated_at: ago(400),
  customer_email: 'buyer@example.com', owner_key: 'own1', retail_total_cents: 5000, has_provider_ref: false, has_payment_ref: true, error_message: null, ...o,
})
const build = (e: AttentionEvidence | null, extra: Partial<{ fulfilment: Fulfilment | null; health: Health | null }> = {}) =>
  buildAttention({ evidence: e, fulfilment: extra.fulfilment ?? null, health: extra.health ?? null, overview: null, now: NOW })
const one = (e: AttentionEvidence): Incident => { const a = build(e); expect(a.incidents).toHaveLength(1); return a.incidents[0] }

describe('print orders: payment must be PROVEN before anything is called paid-and-failed', () => {
  it('error + payment recorded with a reference + never placed: Critical, payment confirmed', () => {
    const i = one(evidence({ orders: [order()] }))
    expect(i.severity).toBe('critical'); expect(i.payment.state).toBe('confirmed'); expect(i.title).toMatch(/failed before reaching the print provider/)
    expect(i.link).toMatchObject({ tab: 'fulfilment', focus: 'order-ord-0000-aaaa' }); expect(i.customer).toBe('buyer@example.com')
  })
  it('error with the provider holding a reference: Critical, worded as a provider-reported failure', () => {
    const i = one(evidence({ orders: [order({ has_provider_ref: true })] }))
    expect(i.severity).toBe('critical'); expect(i.title).toMatch(/Print provider reported a failure/)
  })
  it('error with NO payment recorded: never Critical, payment unverified, and it does not claim the customer paid', () => {
    const i = one(evidence({ orders: [order({ paid_at: null, has_payment_ref: false })] }))
    expect(i.severity).toBe('warning'); expect(i.payment.state).toBe('unverified'); expect(i.title).toMatch(/payment not verified/); expect(`${i.title} ${i.detail}`).not.toMatch(/customer paid/i)
  })
  it('marked paid but with no payment reference: unverified, capped at Warning', () => {
    const i = one(evidence({ orders: [order({ has_payment_ref: false })] }))
    expect(i.severity).toBe('warning'); expect(i.payment.state).toBe('unverified')
  })
  it('paid and not yet placed: nothing inside the grace period, a Warning after it, Critical only when payment is confirmed and it has been long', () => {
    const paid = (min: number, f: Partial<AttentionEvidence['orders'][number]> = {}) => order({ status: 'paid', paid_at: ago(min), ...f })
    expect(build(evidence({ orders: [paid(THRESHOLDS.paidNotPlacedWarnMin - 1)] })).incidents).toHaveLength(0)
    expect(one(evidence({ orders: [paid(THRESHOLDS.paidNotPlacedWarnMin + 5)] })).severity).toBe('warning')
    expect(one(evidence({ orders: [paid(3 * H)] })).severity).toBe('critical')
    expect(one(evidence({ orders: [paid(3 * H, { has_payment_ref: false })] })).severity).toBe('warning')
  })
  it('a paid order that WAS placed (or has a provider reference) is not "never reached the provider"', () => {
    expect(build(evidence({ orders: [order({ status: 'paid', placed_at: ago(60) })] })).incidents).toHaveLength(0)
    expect(build(evidence({ orders: [order({ status: 'paid', has_provider_ref: true })] })).incidents).toHaveLength(0)
  })
  it('held for artwork review: Warning, Critical only after the wait threshold and with confirmed payment', () => {
    expect(one(evidence({ orders: [order({ status: 'withheld', paid_at: ago(H) })] })).severity).toBe('warning')
    expect(one(evidence({ orders: [order({ status: 'withheld', paid_at: ago(THRESHOLDS.withheldCritHours * H + 5) })] })).severity).toBe('critical')
  })
  it('waiting on the customer to approve artwork is Informational (their step), a Warning only after a week', () => {
    expect(one(evidence({ orders: [order({ status: 'awaiting_artwork', paid_at: ago(2 * D) })] })).severity).toBe('info')
    expect(one(evidence({ orders: [order({ status: 'awaiting_artwork', paid_at: ago(8 * D) })] })).severity).toBe('warning')
  })
  it('placed but not shipped: ignored until it is slower than usual, then a Warning (never Critical); shipped and delivered are never incidents', () => {
    const placed = (days: number, f: Partial<AttentionEvidence['orders'][number]> = {}) => order({ status: 'placed', placed_at: ago(days * D), paid_at: ago(days * D + 30), has_provider_ref: true, ...f })
    expect(build(evidence({ orders: [placed(3)] })).incidents).toHaveLength(0)
    expect(one(evidence({ orders: [placed(THRESHOLDS.placedNoShipWarnDays + 1)] })).severity).toBe('warning')
    expect(build(evidence({ orders: [placed(20, { shipped_at: ago(10 * D) })] })).incidents).toHaveLength(0)
    expect(build(evidence({ orders: [order({ status: 'delivered' }), order({ id: 'o2', status: 'shipped' }), order({ id: 'o3', status: 'cancelled' })] })).incidents).toHaveLength(0)
  })
})

describe('paid purchases: only proven non-delivery', () => {
  const purchase = (o: Partial<AttentionEvidence['purchases'][number]> = {}): AttentionEvidence['purchases'][number] => ({
    id: 'pur-1', paid_at: ago(3 * H), amount_cents: 1900, sku_id: 'credits60', sku_kind: 'credits', has_charge: true, email: 'c@example.com', user_id: 'u-1234567890', gap: 'credits_not_granted', ...o,
  })
  it('credits paid for with no ledger entry: Critical, in plain words, linked to the customer', () => {
    const i = one(evidence({ purchases: [purchase()] }))
    expect(i.severity).toBe('critical'); expect(i.title).toBe('Credits paid for but not granted'); expect(i.payment.state).toBe('confirmed')
    expect(i.link).toMatchObject({ tab: 'customers', query: 'c@example.com' }); expect(i.evidence.join(' ')).toMatch(/No credit_ledger row/)
  })
  it('purchased artwork with no entitlement: worded as not delivered or made accessible', () => {
    const i = one(evidence({ purchases: [purchase({ gap: 'no_entitlement', sku_kind: 'single', sku_id: 'single1' })] }))
    expect(i.title).toBe('Purchased artwork not delivered or made accessible'); expect(i.status).toBe('Paid, no entitlement')
  })
  it('no Stripe charge reference: unverified, Warning', () => {
    const i = one(evidence({ purchases: [purchase({ has_charge: false })] }))
    expect(i.severity).toBe('warning'); expect(i.payment.state).toBe('unverified')
  })
  it('a buyer with no email is identified by a short account id, never blank', () => {
    expect(one(evidence({ purchases: [purchase({ email: null })] })).customer).toBe('Account u-123456')
  })
})

describe('paid Gift Shop generations', () => {
  const gen = (o: Partial<AttentionEvidence['gift'][number]> = {}): AttentionEvidence['gift'][number] => ({
    generation_id: 'gen-1', session_id: 'ses-1', product_id: 'mug', effect_id: 'marionettes', kind: 'paid', status: 'failed', created_at: ago(3 * H), updated_at: ago(2 * H),
    error: 'format_not_allowed', pack_status: 'consumed', pack_paid_at: ago(4 * H), session_has_order: false, email: 'g@example.com', ...o,
  })
  it('failed, with a paid pack on record: Critical, and the recorded error is shown as evidence', () => {
    const i = one(evidence({ gift: [gen()] }))
    expect(i.severity).toBe('critical'); expect(i.title).toBe('Paid Gift Shop artwork generation failed'); expect(i.payment.state).toBe('confirmed'); expect(i.evidence.join(' ')).toMatch(/format_not_allowed/)
  })
  it('failed but no paid pack can be tied to it: Warning, payment unverified', () => {
    const i = one(evidence({ gift: [gen({ pack_status: null, pack_paid_at: null })] }))
    expect(i.severity).toBe('warning'); expect(i.payment.state).toBe('unverified')
  })
  it('a refunded pack is resolved: no incident', () => {
    expect(build(evidence({ gift: [gen({ pack_status: 'refunded' })] })).incidents).toHaveLength(0)
  })
  it('stalled: Warning at first, Critical after an hour (confirmed payment only)', () => {
    expect(one(evidence({ gift: [gen({ status: 'generating', updated_at: ago(30) })] })).severity).toBe('warning')
    expect(one(evidence({ gift: [gen({ status: 'generating', updated_at: ago(THRESHOLDS.genStallCritMin + 5) })] })).severity).toBe('critical')
    expect(one(evidence({ gift: [gen({ status: 'generating', updated_at: ago(3 * H), pack_status: null, pack_paid_at: null })] })).severity).toBe('warning')
  })
  it('a post-purchase correction counts as paid only when the session has an order', () => {
    expect(one(evidence({ gift: [gen({ kind: 'correction', pack_status: null, pack_paid_at: null, session_has_order: true })] })).severity).toBe('critical')
    expect(one(evidence({ gift: [gen({ kind: 'correction', pack_status: null, pack_paid_at: null, session_has_order: false })] })).severity).toBe('warning')
  })
  it('repeated failures of the same product and effect are ONE incident', () => {
    const a = build(evidence({ gift: [gen({ generation_id: 'g1' }), gen({ generation_id: 'g2', created_at: ago(5 * H) })] }))
    expect(a.incidents).toHaveLength(1); expect(a.incidents[0].since).toBe(ago(5 * H))
  })
})

describe('print artwork jobs fold into the order they belong to', () => {
  const job = (o: Partial<AttentionEvidence['assets'][number]> = {}): AttentionEvidence['assets'][number] => ({ order_id: 'ord-0000-aaaa', item_index: 0, status: 'failed', error: 'qa_defect', updated_at: ago(2 * H), attempts: 1, customer_email: 'buyer@example.com', has_payment_ref: true, ...o })
  it('an order already in error plus a failed job is ONE incident carrying both facts', () => {
    const a = build(evidence({ orders: [order()], assets: [job()] }))
    expect(a.incidents).toHaveLength(1); expect(a.incidents[0].evidence.join(' ')).toMatch(/Print artwork item 1: failed \(qa_defect\)/)
  })
  it('a failed job on a paid, payment-confirmed order with no order-level incident: Critical; unconfirmed: Warning', () => {
    expect(one(evidence({ assets: [job()] })).severity).toBe('critical')
    expect(one(evidence({ assets: [job({ has_payment_ref: false })] })).severity).toBe('warning')
  })
  it('review is a Warning; a job stalled less than the threshold is ignored', () => {
    expect(one(evidence({ assets: [job({ status: 'review' })] })).title).toBe('Print artwork awaiting your review')
    expect(build(evidence({ assets: [job({ status: 'upscaling', updated_at: ago(THRESHOLDS.assetStallWarnMin - 5) })] })).incidents).toHaveLength(0)
    expect(one(evidence({ assets: [job({ status: 'upscaling', updated_at: ago(2 * H) })] })).title).toBe('Print artwork preparation stalled')
  })
})

describe('system incidents are never Critical, and ordinary things are never incidents', () => {
  const health = (incidents: Health['incidents']): Health => ({ days: 7, median_ms: null, p95_ms: null, failure_pct: null, open_incidents: incidents.length, hourly: [], incidents })
  const inc = (o: Partial<Health['incidents'][number]> = {}): Health['incidents'][number] => ({ incident_id: 'INC-1', severity: 'fatal', surface: 'portraits', component: 'generate', summary: 'Render crashed', count: 3, first_seen: ago(H), last_seen: ago(5), status: 'open', ...o })
  it('open fatal/error: Warning at most; warn or acknowledged: Informational; resolved: absent', () => {
    expect(build(evidence(), { health: health([inc()]) }).incidents[0].severity).toBe('warning')
    expect(build(evidence(), { health: health([inc({ severity: 'warn' })]) }).incidents[0].severity).toBe('info')
    expect(build(evidence(), { health: health([inc({ status: 'ack' })]) }).incidents[0].severity).toBe('info')
    expect(build(evidence(), { health: health([inc({ status: 'resolved' })]) }).incidents).toHaveLength(0)
  })
  it('an empty evidence set is a clear board (and says what was checked)', () => {
    const a = build(evidence())
    expect(a.incidents).toHaveLength(0); expect(a.alertCount).toBe(0); expect(a.coverage.mode).toBe('full'); expect(a.coverage.unavailable).toEqual([]); expect(a.coverage.checked.length).toBeGreaterThanOrEqual(4)
  })
  it('credits held, abandoned sessions and routine rejections have no input path at all: nothing but evidence rows creates an incident', () => {
    const a = buildAttention({ evidence: evidence(), fulfilment: null, health: null, overview: { credits_held: 999, orders_in_error: 0, orders_in_error_oldest: null } as never, now: NOW })
    expect(a.incidents).toHaveLength(0)
  })
})

describe('coverage: not checked is never presented as clear', () => {
  it('a source the database cannot read is listed as not checked, with a note', () => {
    const e = evidence(); e.blocks.gift = 'unavailable'; e.blocks.assets = 'unavailable'
    const a = build(e)
    expect(a.coverage.unavailable).toEqual(['Paid Gift Shop generations', 'Print artwork preparation']); expect(a.coverage.note).toMatch(/not checked/i)
    expect(a.coverage.checked.join(' ')).not.toMatch(/Gift Shop generations/)
  })
  it('without migration 068 only warnings are possible, payment is never claimed, and the limits are stated', () => {
    const fulfilment = { orders: 3, in_error: 2, retail_cents: 0, wholesale_cents: 0, margin_pct: null, recent: [{ id: 'o-err', status: 'error', created_at: ago(2 * D), customer_email: 'e@example.com', owner_key: null, retail_total_cents: 5000, prodigi_order_id: null, tracking_url: null, error_message: 'boom', items: [] }, { id: 'o-ok', status: 'delivered', created_at: ago(9 * D), customer_email: 'd@example.com', owner_key: null, retail_total_cents: 5000, prodigi_order_id: 'x', tracking_url: null, error_message: null, items: [] }] } as Fulfilment
    const a = buildAttention({ evidence: null, fulfilment, health: null, overview: { orders_in_error: 4, orders_in_error_oldest: ago(30 * D), credits_held: 50 } as never, now: NOW })
    expect(a.coverage.mode).toBe('limited'); expect(a.incidents.every(i => i.severity === 'warning' && i.payment.state === 'unverified')).toBe(true)
    expect(a.incidents.map(i => i.key).sort()).toEqual(['order:o-err', 'orders-in-error-older']); expect(a.incidents.find(i => i.key === 'orders-in-error-older')!.title).toMatch(/^3 more print orders in error/)
    expect(a.coverage.unavailable).toContain('Paid credit and artwork purchases'); expect(a.coverage.note).toMatch(/migration 068/)
    expect(JSON.stringify(a.incidents)).not.toMatch(/customer paid|charged/i)
  })
})

describe('ordering, counts, dedupe and range independence', () => {
  it('sorted by severity, then oldest first; counts and the badge exclude Informational', () => {
    const a = build(evidence({ orders: [
      order({ id: 'w', status: 'withheld', paid_at: ago(H) }),
      order({ id: 'c-new', paid_at: ago(300), updated_at: ago(100) }),
      order({ id: 'c-old', paid_at: ago(900), updated_at: ago(800) }),
      order({ id: 'i', status: 'awaiting_artwork', paid_at: ago(D) }),
    ] }))
    expect(a.incidents.map(i => i.key)).toEqual(['order:c-old', 'order:c-new', 'order:w', 'order:i'])
    expect(a.counts).toEqual({ critical: 2, warning: 1, info: 1 }); expect(a.alertCount).toBe(3)
  })
  it('the same order twice in the evidence is one incident', () => {
    expect(build(evidence({ orders: [order(), order()] })).incidents).toHaveLength(1)
  })
  it('an unresolved incident stays visible however old (no date range), flagged long-standing', () => {
    const i = one(evidence({ orders: [order({ updated_at: ago(400 * D), paid_at: ago(401 * D), created_at: ago(401 * D) })] }))
    expect(i.ageMinutes).toBeGreaterThan(399 * D); expect(i.longStanding).toBe(true); expect(i.severity).toBe('critical')
  })
  it('every incident states when it began, how long it has lasted, and its current status', () => {
    const i = one(evidence({ orders: [order({ updated_at: ago(90) })] }))
    expect(i.since).toBe(ago(90)); expect(i.ageMinutes).toBe(90); expect(i.status).toBeTruthy()
  })
})

describe('helpers', () => {
  it('formatAge', () => {
    expect(formatAge(0)).toBe('under a minute'); expect(formatAge(12)).toBe('12 min'); expect(formatAge(185)).toBe('3 h 5 min'); expect(formatAge(120)).toBe('2 h'); expect(formatAge(2 * D + 4 * H)).toBe('2 d 4 h')
  })
  it('incidentsForCustomer matches email case-insensitively and never matches a blank', () => {
    const a = build(evidence({ orders: [order({ customer_email: 'Buyer@Example.com' })] }))
    expect(incidentsForCustomer(a.incidents, 'buyer@example.com')).toHaveLength(1); expect(incidentsForCustomer(a.incidents, null)).toHaveLength(0); expect(incidentsForCustomer(a.incidents, '')).toHaveLength(0)
  })
  it('funnelAvailability tells "never tracked" from "unknown"', () => {
    expect(funnelAvailability({ upload_complete: 'x' })('upload_complete')).toBe('tracked'); expect(funnelAvailability({ upload_complete: 'x' })('checkout_open')).toBe('not_tracked'); expect(funnelAvailability(null)('checkout_open')).toBe('unknown')
  })
})
