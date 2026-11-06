// lib/admin/attention.ts
//
// "Needs attention": turns EVIDENCE rows (migration 068, plus what the panel already loads) into customer-impacting incidents.
// Pure: no I/O, no clock except the `now` it is given. Every rule here is a statement about what we can PROVE:
//
//   * An order is never called "paid but not delivered" from its status alone. Payment must be recorded (paid_at AND a payment
//     reference); otherwise the incident is shown with payment UNVERIFIED and is never Critical.
//   * A paid credit purchase is a failure only if the credit ledger has no entry for that Stripe session; a paid single/bundle
//     only if it has no entitlement. A source the database cannot read is reported as "not checked", never as "all clear".
//   * Ordinary things are not incidents: unused credits, expected processing time (grace periods below), abandoned sessions,
//     free-tier or routine generation rejections, orders waiting on the customer.
//   * One underlying problem is one incident (keyed by order, purchase, Gift product+effect, or logged incident).
//
// Severity thresholds are constants here, so changing one is a code change with a test, not a migration.

import { ACK_BUCKET, type AckRow, type AttentionEvidence, type AttentionBlock, type Fulfilment, type Health, type Overview } from './panel-types'
import type { AdminTab } from './tabs'

export type Severity = 'critical' | 'warning' | 'info'
export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 }
export const SEVERITY_LABEL: Record<Severity, string> = { critical: 'Critical', warning: 'Warning', info: 'Informational' }

export const THRESHOLDS = {
  /** A paid order not yet sent to the print provider: normal for a few minutes. */
  paidNotPlacedWarnMin: 20,
  paidNotPlacedCritMin: 120,
  /** Held for artwork review by the print-quality check: needs a person; critical once the customer has waited this long. */
  withheldCritHours: 48,
  /** Paid Gift order waiting for the customer to approve artwork: informational (their move) until this long. */
  awaitingArtworkWarnDays: 7,
  /** Sent to the print provider but not shipped. Print lead times vary; this is a "slower than usual" flag, never critical. */
  placedNoShipWarnDays: 10,
  /** A paid Gift generation that has been pending/generating this long (the SQL already requires 15 minutes). */
  genStallWarnMin: 15,
  genStallCritMin: 60,
  /** Print artwork preparation making no progress. */
  assetStallWarnMin: 30,
  /** Shown as "long-standing" so old records are visible as old, not hidden. */
  longStandingDays: 30,
} as const

export type PaymentState = 'confirmed' | 'unverified' | 'not_applicable'

export type Incident = {
  /** Stable identity of the underlying problem; also the DOM anchor. */
  key: string
  severity: Severity
  kind: 'order' | 'purchase' | 'generation' | 'system'
  title: string
  /** One plain sentence: what is wrong and what the customer experiences. */
  detail: string
  customer: string | null
  /** Order / purchase / generation identifiers, labelled. */
  refs: Array<{ label: string; value: string }>
  /** When the problem began (ISO) and how long it has been unresolved. */
  since: string
  ageMinutes: number
  longStanding: boolean
  /** Current status in plain words. */
  status: string
  payment: { state: PaymentState; note: string }
  /** The facts this classification rests on, each one checkable in an existing record. */
  evidence: string[]
  /** Where to look: an existing Admin tab, optionally a row to focus or a customer search. */
  link: { tab: AdminTab; focus?: string; query?: string; label: string }
}

export type Coverage = {
  /** 'full' = the evidence function answered; 'limited' = it is not installed and only the always-available data was used. */
  mode: 'full' | 'limited'
  checked: string[]
  /** Sources that could not be checked: shown as "not checked", never as clear. */
  unavailable: string[]
  note: string | null
}

export type Acknowledged = { incident: Incident; ack: AckRow }

export type Attention = {
  /** The ACTIVE queue: not acknowledged, or marked Urgent. Urgent first, then by severity. */
  incidents: Incident[]
  /** Marked known / testing / resolved: out of the active queue and the counts, still listed. */
  acknowledged: Acknowledged[]
  /** Marked archived: history. */
  archived: Acknowledged[]
  /** key -> the current Urgent mark, for incidents that are in the active queue because a person marked them. */
  urgent: Record<string, AckRow>
  /** key -> the acknowledgement that stopped holding because the incident's status changed (so it is back in the active queue). */
  reopened: Record<string, { ack: AckRow; nowStatus: string }>
  /** key -> every workflow change ever made to it, newest first (the history). */
  history: Record<string, AckRow[]>
  /** False when migration 070 is not installed: workflow changes are then not offered. */
  ackAvailable: boolean
  /** Active incidents by SEVERITY. Workflow status is separate from severity. */
  counts: { critical: number; warning: number; info: number }
  /** What the persistent header/nav badge shows: active critical + warning, plus anything marked Urgent. */
  alertCount: number
  coverage: Coverage
  generatedAt: string | null
}

const BLOCK_LABEL: Record<AttentionBlock, string> = {
  orders: 'Print orders', purchases: 'Paid credit and artwork purchases', gift: 'Paid Gift Shop generations',
  assets: 'Print artwork preparation', tracking: 'Funnel tracking',
}
const CHECKED_LABEL: Record<Exclude<AttentionBlock, 'tracking'>, string> = {
  orders: 'Print orders: errors, held, unplaced after payment, slow',
  purchases: 'Paid purchases: credits granted, artwork accessible',
  gift: 'Paid Gift Shop generations: failed or stalled',
  assets: 'Print artwork preparation on paid orders',
}

const MIN = 60_000
const minutesBetween = (fromIso: string | null | undefined, now: Date): number | null => {
  const t = fromIso ? Date.parse(fromIso) : NaN
  return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / MIN)) : null
}
const shortId = (id: string) => id.slice(0, 8)
const isoOrNow = (iso: string | null | undefined, now: Date) => (iso && Number.isFinite(Date.parse(iso)) ? iso : now.toISOString())

/** "12 min", "3 h 5 min", "2 d 4 h". */
export function formatAge(minutes: number): string {
  if (minutes < 1) return 'under a minute'
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  if (h < 24) return `${h} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`
  const d = Math.floor(h / 24)
  return `${d} d${h % 24 ? ` ${h % 24} h` : ''}`
}

function make(partial: Omit<Incident, 'ageMinutes' | 'longStanding'>, now: Date): Incident {
  const age = minutesBetween(partial.since, now) ?? 0
  return { ...partial, ageMinutes: age, longStanding: age >= THRESHOLDS.longStandingDays * 24 * 60 }
}

const PAYMENT_OK = (when: string | null): { state: PaymentState; note: string } => ({ state: 'confirmed', note: `Payment recorded${when ? ` on ${when.slice(0, 10)}` : ''} with a payment reference.` })
const PAYMENT_UNVERIFIED = (why: string): { state: PaymentState; note: string } => ({ state: 'unverified', note: why })

function orderIncident(o: AttentionEvidence['orders'][number], now: Date): Incident | null {
  const paid = !!o.paid_at
  const confirmed = paid && o.has_payment_ref
  const payment = confirmed ? PAYMENT_OK(o.paid_at)
    : paid ? PAYMENT_UNVERIFIED('Marked paid, but no payment reference is recorded on the order.')
    : PAYMENT_UNVERIFIED('No payment is recorded on this order.')
  const customer = o.customer_email
  const refs = [{ label: 'Order', value: o.id }]
  const base = { key: `order:${o.id}`, kind: 'order' as const, customer, refs, payment, link: { tab: 'fulfilment' as AdminTab, focus: `order-${o.id}`, label: 'Open in Fulfilment' } }
  const evidence: string[] = []
  if (paid) evidence.push(`Paid at ${o.paid_at}`); else evidence.push('No paid_at on the order')
  evidence.push(o.has_provider_ref ? 'The print provider has a reference for it' : 'No print-provider reference')

  switch (o.status) {
    case 'error': {
      const since = isoOrNow(o.updated_at ?? o.paid_at ?? o.created_at, now)
      if (o.error_message) evidence.push(`Recorded error: ${o.error_message}`)
      if (confirmed) {
        return make({ ...base, severity: 'critical', since,
          title: o.has_provider_ref ? 'Print provider reported a failure on a paid order' : 'Paid print order failed before reaching the print provider',
          detail: o.has_provider_ref ? 'The customer paid and the print provider reported a failure after taking the order.' : 'The customer paid and the order was not placed with the print provider, so nothing is being made.',
          status: o.has_provider_ref ? 'Error after placement' : 'Error, not placed', evidence }, now)
      }
      return make({ ...base, severity: 'warning', since, title: 'Print order in error, payment not verified',
        detail: 'The order is in error. Payment could not be confirmed from its records, so check the payment before contacting the customer.',
        status: 'Error, payment unverified', evidence }, now)
    }
    case 'paid':
    case 'created': {
      if (!paid || o.placed_at || o.has_provider_ref) return null
      const age = minutesBetween(o.paid_at, now) ?? 0
      if (age < THRESHOLDS.paidNotPlacedWarnMin) return null                     // expected processing delay
      const critical = confirmed && age >= THRESHOLDS.paidNotPlacedCritMin
      return make({ ...base, severity: critical ? 'critical' : 'warning', since: isoOrNow(o.paid_at, now),
        title: critical ? 'Paid print order never reached the print provider' : 'Paid print order not yet sent to the print provider',
        detail: critical ? `The customer paid ${formatAge(age)} ago and the order has not been placed with the print provider.` : `Paid ${formatAge(age)} ago and not yet placed. Under ${formatAge(THRESHOLDS.paidNotPlacedCritMin)} is usually still processing.`,
        status: 'Paid, not placed', evidence }, now)
    }
    case 'withheld': {
      const age = minutesBetween(o.paid_at ?? o.created_at, now) ?? 0
      const critical = confirmed && age >= THRESHOLDS.withheldCritHours * 60
      return make({ ...base, severity: critical ? 'critical' : 'warning', since: isoOrNow(o.paid_at ?? o.created_at, now),
        title: 'Paid order held for artwork review',
        detail: 'The print-quality check held this order for a person to review the artwork. The customer is waiting.',
        status: 'Held for review', evidence }, now)
    }
    case 'awaiting_artwork': {
      const age = minutesBetween(o.paid_at ?? o.created_at, now) ?? 0
      const late = age >= THRESHOLDS.awaitingArtworkWarnDays * 24 * 60
      return make({ ...base, severity: late ? 'warning' : 'info', since: isoOrNow(o.paid_at ?? o.created_at, now),
        title: late ? 'Paid Gift order still waiting for artwork approval' : 'Paid Gift order waiting for artwork approval',
        detail: late ? `Waiting ${formatAge(age)} for the customer to approve the artwork.` : 'Waiting on the customer to approve the artwork. This is their step, not a failure.',
        status: 'Awaiting artwork', evidence }, now)
    }
    case 'placed':
    case 'in_production': {
      if (o.shipped_at) return null
      const from = o.placed_at ?? o.paid_at
      const age = minutesBetween(from, now)
      if (age == null || age < THRESHOLDS.placedNoShipWarnDays * 24 * 60) return null
      return make({ ...base, severity: 'warning', since: isoOrNow(from, now),
        title: 'Print order slower than usual',
        detail: `Placed with the print provider ${formatAge(age)} ago and not shipped.`,
        status: o.status === 'placed' ? 'Placed, not shipped' : 'In production', evidence }, now)
    }
    default: return null
  }
}

function purchaseIncident(p: AttentionEvidence['purchases'][number], now: Date): Incident {
  const credits = p.gap === 'credits_not_granted'
  const confirmed = p.has_charge
  return make({
    key: `purchase:${p.id}`, kind: 'purchase', severity: confirmed ? 'critical' : 'warning',
    title: credits ? 'Credits paid for but not granted' : 'Purchased artwork not delivered or made accessible',
    detail: credits ? 'The purchase is marked paid but the customer\'s credit ledger has no entry for that payment, so the credits never arrived.'
      : 'The purchase is marked paid but no entitlement exists for it, so the customer cannot use what they bought.',
    customer: p.email ?? (p.user_id ? `Account ${shortId(p.user_id)}` : null),
    refs: [{ label: 'Purchase', value: p.id }, { label: 'Product', value: p.sku_id }],
    since: isoOrNow(p.paid_at, now),
    status: credits ? 'Paid, credits not in ledger' : 'Paid, no entitlement',
    payment: confirmed ? PAYMENT_OK(p.paid_at) : PAYMENT_UNVERIFIED('Marked paid, but no Stripe charge reference is recorded.'),
    evidence: [`Purchase paid at ${p.paid_at}`, confirmed ? 'A Stripe charge reference is recorded' : 'No Stripe charge reference recorded',
      credits ? 'No credit_ledger row with reason "purchase" for this Stripe session' : 'No entitlements row for this purchase'],
    link: { tab: 'customers', query: p.email ?? undefined, label: 'Find the customer' },
  }, now)
}

function giftIncidents(rows: AttentionEvidence['gift'], now: Date): Incident[] {
  const byKey = new Map<string, Incident>()
  for (const g of rows) {
    if (g.pack_status === 'refunded') continue                                   // refunded: resolved
    const key = `gift:${g.session_id}:${g.product_id}:${g.effect_id}`
    const confirmed = g.kind === 'paid' ? (g.pack_status === 'paid' || g.pack_status === 'consumed') && !!g.pack_paid_at : g.session_has_order
    const stalled = g.status !== 'failed'
    const age = minutesBetween(g.updated_at, now) ?? 0
    let severity: Severity
    if (stalled) severity = !confirmed ? 'warning' : age >= THRESHOLDS.genStallCritMin ? 'critical' : 'warning'
    else severity = confirmed ? 'critical' : 'warning'
    const evidence = [
      g.kind === 'paid' ? (confirmed ? `Preview pack ${g.pack_status}, paid ${g.pack_paid_at}` : 'No paid preview pack recorded') : (confirmed ? 'The session has an order' : 'The session has no order'),
      stalled ? `Generation ${g.status} for ${formatAge(age)}` : 'Generation failed, with no later ready result for this product and effect',
      ...(g.error ? [`Recorded error: ${g.error}`] : []),
    ]
    const inc = make({
      key, kind: 'generation', severity,
      title: stalled ? 'Paid Gift Shop artwork generation stalled' : 'Paid Gift Shop artwork generation failed',
      detail: stalled ? `A paid ${g.product_id} generation (${g.effect_id}) has not progressed for ${formatAge(age)}.` : `A paid ${g.product_id} generation (${g.effect_id}) failed and has not been redone.`,
      customer: g.email, refs: [{ label: 'Generation', value: g.generation_id }, { label: 'Session', value: g.session_id }],
      since: isoOrNow(stalled ? g.updated_at : g.created_at, now),
      status: stalled ? 'Stalled' : 'Failed',
      payment: confirmed ? { state: 'confirmed', note: g.kind === 'paid' ? 'A paid preview pack is recorded for this generation.' : 'The Gift session has an order.' } : PAYMENT_UNVERIFIED('Payment could not be tied to this generation.'),
      evidence, link: { tab: 'customers', query: g.email ?? undefined, label: 'Find the customer' },
    }, now)
    const prior = byKey.get(key)
    if (!prior || SEVERITY_RANK[inc.severity] < SEVERITY_RANK[prior.severity] || (inc.severity === prior.severity && inc.since < prior.since)) byKey.set(key, inc)
  }
  return [...byKey.values()]
}

/** Folds print-artwork job problems into the order's incident (same underlying problem), or creates one. */
function applyAssets(map: Map<string, Incident>, rows: AttentionEvidence['assets'], now: Date) {
  for (const a of rows) {
    const key = `order:${a.order_id}`
    const failed = a.status === 'failed' || a.status === 'rejected'
    const review = a.status === 'review'
    const age = minutesBetween(a.updated_at, now) ?? 0
    if (!failed && !review && age < THRESHOLDS.assetStallWarnMin) continue
    const line = `Print artwork item ${a.item_index + 1}: ${a.status}${a.error ? ` (${a.error})` : ''}${!failed && !review ? ` for ${formatAge(age)}` : ''}`
    const existing = map.get(key)
    if (existing) {
      existing.evidence.push(line)
      if (failed && existing.payment.state === 'confirmed' && SEVERITY_RANK.critical < SEVERITY_RANK[existing.severity]) existing.severity = 'critical'
      continue
    }
    const confirmed = a.has_payment_ref
    map.set(key, make({
      key, kind: 'order', severity: failed && confirmed ? 'critical' : 'warning',
      title: failed ? 'Print artwork failed preparation on a paid order' : review ? 'Print artwork awaiting your review' : 'Print artwork preparation stalled',
      detail: failed ? 'The artwork for a paid print order could not be prepared, so it cannot be sent to print.' : review ? 'The print-quality check wants a person to look at the artwork before the order goes to print.' : `Artwork preparation has made no progress for ${formatAge(age)}.`,
      customer: a.customer_email, refs: [{ label: 'Order', value: a.order_id }], since: isoOrNow(a.updated_at, now),
      status: failed ? 'Artwork failed' : review ? 'Artwork in review' : 'Artwork stalled',
      payment: confirmed ? { state: 'confirmed', note: 'The order has a payment reference.' } : PAYMENT_UNVERIFIED('The order has no payment reference.'),
      evidence: [line], link: { tab: 'fulfilment', focus: `order-${a.order_id}`, label: 'Open in Fulfilment' },
    }, now))
  }
}

function systemIncidents(h: Health | null, now: Date): Incident[] {
  if (!h) return []
  return h.incidents.filter(i => i.status === 'open' || i.status === 'ack').map(i => {
    const loud = (i.severity === 'fatal' || i.severity === 'error') && i.status === 'open'
    return make({
      key: `incident:${i.incident_id}`, kind: 'system', severity: loud ? 'warning' : 'info',
      title: i.summary, detail: `${i.surface} · ${i.component}${i.count > 1 ? ` · seen ${i.count} times` : ''}. A logged system error: it is not tied to a verified customer payment, so it is never rated Critical.`,
      customer: null, refs: [{ label: 'Incident', value: i.incident_id }], since: isoOrNow(i.first_seen, now),
      status: i.status === 'ack' ? 'Acknowledged' : 'Open', payment: { state: 'not_applicable', note: 'Not tied to a payment.' },
      evidence: [`Logged ${i.count} time${i.count === 1 ? '' : 's'}, last at ${i.last_seen}`, `Severity as logged: ${i.severity}`],
      link: { tab: 'health', focus: `inc-${i.incident_id}`, label: 'Open in Health' },
    }, now)
  })
}

export function buildAttention(input: {
  evidence: AttentionEvidence | null
  fulfilment: Fulfilment | null
  health: Health | null
  overview: Overview | null
  now: Date
  /** Active acknowledgements (migration 070); null/undefined = not installed. */
  acks?: AckRow[] | null
}): Attention {
  const { evidence, fulfilment, health, overview, now } = input
  const map = new Map<string, Incident>()
  const add = (i: Incident | null) => { if (i && !map.has(i.key)) map.set(i.key, i) }
  const coverage: Coverage = { mode: evidence ? 'full' : 'limited', checked: [], unavailable: [], note: null }

  if (evidence) {
    for (const o of evidence.orders) add(orderIncident(o, now))
    for (const p of evidence.purchases) add(purchaseIncident(p, now))
    for (const g of giftIncidents(evidence.gift, now)) add(g)
    applyAssets(map, evidence.assets, now)
    for (const b of ['orders', 'purchases', 'gift', 'assets'] as const) {
      if (evidence.blocks[b] === 'ok') coverage.checked.push(CHECKED_LABEL[b]); else coverage.unavailable.push(BLOCK_LABEL[b])
    }
    if (coverage.unavailable.length) coverage.note = 'Some sources could not be read by this database yet, so they were not checked. That is not the same as clear.'
  } else {
    // Migration 068 not installed: only what the panel always had. Status alone proves nothing about payment, so these are Warnings.
    const errs = fulfilment?.recent.filter(o => o.status === 'error') ?? []
    for (const o of errs) {
      add(make({
        key: `order:${o.id}`, kind: 'order', severity: 'warning', title: 'Print order in error, payment not verified here',
        detail: 'The order is in error. This view cannot confirm payment, so check the payment before contacting the customer.',
        customer: o.customer_email, refs: [{ label: 'Order', value: o.id }], since: isoOrNow(o.created_at, now), status: 'Error, payment unverified',
        payment: PAYMENT_UNVERIFIED('Payment is not checked in this limited view.'),
        evidence: ['Order status is error', ...(o.error_message ? [`Recorded error: ${o.error_message.slice(0, 200)}`] : [])],
        link: { tab: 'fulfilment', focus: `order-${o.id}`, label: 'Open in Fulfilment' },
      }, now))
    }
    const older = (overview?.orders_in_error ?? fulfilment?.in_error ?? 0) - errs.length
    if (older > 0) {
      add(make({
        key: 'orders-in-error-older', kind: 'order', severity: 'warning', title: `${older} more print ${older === 1 ? 'order' : 'orders'} in error, older than the latest 40`,
        detail: 'Orders in error beyond the most recent 40 cannot be listed in this limited view.', customer: null, refs: [], since: isoOrNow(overview?.orders_in_error_oldest, now),
        status: 'Error, payment unverified', payment: PAYMENT_UNVERIFIED('Payment is not checked in this limited view.'),
        evidence: ['Counted from print orders with status error'], link: { tab: 'fulfilment', label: 'Open Fulfilment' },
      }, now))
    }
    coverage.checked.push('Print orders in error (latest 40) and open system incidents')
    coverage.unavailable.push('Paid orders never placed', 'Paid credit and artwork purchases', 'Paid Gift Shop generations', 'Print artwork preparation')
    coverage.note = 'Extended checks are not installed (migration 068). Only orders in error and logged incidents are shown, and payment cannot be verified.'
  }
  for (const s of systemIncidents(health, now)) add(s)
  coverage.checked.push('Open system incidents')

  const sorted = [...map.values()].sort((x, y) => SEVERITY_RANK[x.severity] - SEVERITY_RANK[y.severity] || y.ageMinutes - x.ageMinutes || x.key.localeCompare(y.key))

  // History = every row; the CURRENT mark for a key is its un-revoked row. A mark only holds while the incident is in the status it
  // was marked in: a changed status is new information, so the incident returns to the active queue (and says why).
  const history: Record<string, AckRow[]> = {}
  const current = new Map<string, AckRow>()
  for (const a of input.acks ?? []) {
    ;(history[a.incident_key] ??= []).push(a)
    if (!a.revoked_at) current.set(a.incident_key, a)
  }
  for (const k of Object.keys(history)) history[k].sort((p, q) => Date.parse(q.created_at) - Date.parse(p.created_at))

  const active: Incident[] = [], acknowledged: Acknowledged[] = [], archived: Acknowledged[] = []
  const urgent: Record<string, AckRow> = {}, reopened: Record<string, { ack: AckRow; nowStatus: string }> = {}
  for (const i of sorted) {
    const a = current.get(i.key)
    if (!a) { active.push(i); continue }
    if (a.status_at_ack !== i.status) { reopened[i.key] = { ack: a, nowStatus: i.status }; active.push(i); continue }
    const bucket = ACK_BUCKET[a.reason]
    if (bucket === 'active') { urgent[i.key] = a; active.push(i) }
    else if (bucket === 'archived') archived.push({ incident: i, ack: a })
    else acknowledged.push({ incident: i, ack: a })
  }
  // Urgent items stay prominent: first in the queue, in severity order among themselves.
  const incidents = [...active.filter(i => urgent[i.key]), ...active.filter(i => !urgent[i.key])]
  const counts = { critical: 0, warning: 0, info: 0 }
  for (const i of incidents) counts[i.severity]++
  const urgentInfo = incidents.filter(i => urgent[i.key] && i.severity === 'info').length
  return {
    incidents, acknowledged, archived, urgent, reopened, history, ackAvailable: input.acks != null,
    counts, alertCount: counts.critical + counts.warning + urgentInfo, coverage, generatedAt: evidence?.generated_at ?? null,
  }
}

/** Incidents that concern one customer (by email, case-insensitive), for the Customers tab. */
export function incidentsForCustomer(incidents: Incident[], email: string | null | undefined): Incident[] {
  const e = email?.trim().toLowerCase()
  return e ? incidents.filter(i => i.customer?.toLowerCase() === e) : []
}

/** Funnel step availability: "not tracked" (never recorded) is different from a real zero. */
export function funnelAvailability(tracked: Record<string, string> | null | undefined): (event: string) => 'tracked' | 'not_tracked' | 'unknown' {
  return (event: string) => (tracked ? (tracked[event] ? 'tracked' : 'not_tracked') : 'unknown')
}
