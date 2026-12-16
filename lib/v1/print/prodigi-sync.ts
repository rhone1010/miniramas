// lib/v1/print/prodigi-sync.ts
//
// Syncs a placed Prodigi order's current status into our DB and fires customer
// notifications. Called by the Prodigi callback endpoint (/api/v1/print/callback)
// and by the reconciliation loop in the asset poller cron.
//
// SECURITY MODEL
// The callback endpoint verifies a shared secret in the URL to prevent random
// internet traffic from triggering API calls. But the secret alone is not the
// trust boundary: every update is re-verified here against the authenticated
// Prodigi API (getOrder) before any DB write or email is sent. The callback body
// is a prompt, never a source of trusted data.
//
// IDEMPOTENCY
// updateShipping does UPDATE WHERE prodigi_order_id = x, so calling this twice
// with the same state is a no-op in the DB. The email side is idempotent via
// print_order_notifications' (order_id, event_key) primary key.
//
// STATUS MAPPING
//   Prodigi → ours
//   Shipment has tracking number         → shipped
//   Stage = Complete (no tracking yet)   → shipped  (conservative; not 'delivered')
//   Stage = InProgress, production done  → in_production
//   Stage = Cancelled                    → cancelled  (admin notified)
//   Everything else                      → no change
//
// NEVER interprets Prodigi 'Complete' as confirmed delivery — that is a product
// decision: the customer holds the parcel, not a Prodigi status flag.

import { getOrder, type OrderResponse } from './prodigi-client'
import {
  getPrintOrderByProdigiId, updateShipping,
  type PrintOrderRow, type PrintOrderStatus,
} from './db'
import { deliverPrintEmail } from './order-email'
import { supabaseAdmin as db } from '@/lib/supabase'

export type SyncResult =
  | { outcome: 'updated';   orderId: string; status: PrintOrderStatus }
  | { outcome: 'unchanged'; orderId: string }
  | { outcome: 'not_found'; prodigiOrderId: string }
  | { outcome: 'error';     prodigiOrderId: string; error: string }

/**
 * Fetches the current Prodigi order and synchronises into our DB.
 * Returns the outcome without throwing — callers can log and continue.
 */
export async function syncProdigiOrder(prodigiOrderId: string): Promise<SyncResult> {
  // 1. Authenticated re-verification. The callback body is ignored; this is
  //    the only source of truth for what Prodigi actually says.
  let prodigiRes: OrderResponse
  try {
    prodigiRes = await getOrder(prodigiOrderId)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[prodigi-sync] getOrder failed:', prodigiOrderId, msg)
    return { outcome: 'error', prodigiOrderId, error: msg }
  }

  const prodigiOrder = prodigiRes.order

  // 2. Find the matching local order.
  const order = await getPrintOrderByProdigiId(prodigiOrderId)
  if (!order) {
    console.warn('[prodigi-sync] no local order for Prodigi id:', prodigiOrderId)
    return { outcome: 'not_found', prodigiOrderId }
  }

  // Record sync time regardless of whether status changed, so the reconciliation
  // query knows not to re-fetch this order for a while.
  await db
    .from('print_orders')
    .update({ prodigi_last_synced_at: new Date().toISOString() })
    .eq('prodigi_order_id', prodigiOrderId)

  // 3. Decide what, if anything, needs to change.
  const derived = deriveStatus(order, prodigiOrder)
  if (!derived) return { outcome: 'unchanged', orderId: order.id }

  const { status, carrier, trackingNumber, trackingUrl, shipments } = derived

  // Store all shipment records for multi-shipment orders (informational; the main
  // tracking fields hold the first shipment for fast reads).
  if (shipments.length) {
    await db
      .from('print_orders')
      .update({ prodigi_shipments: shipments })
      .eq('prodigi_order_id', prodigiOrderId)
  }

  // updateShipping calls notifyPrintOrder which fires the customer email.
  // Duplicate-send protection lives in print_order_notifications (event_key PK).
  await updateShipping({ prodigiOrderId, status, carrier, trackingNumber, trackingUrl })

  // 4. Admin notification for cancellations (not surfaced in the customer email).
  if (status === 'cancelled') {
    await notifyAdminCancellation(order, prodigiOrder).catch(e =>
      console.error('[prodigi-sync] admin cancellation notify failed:',
        e instanceof Error ? e.message : e))
  }

  console.log('[prodigi-sync] updated:', prodigiOrderId, '→', status)
  return { outcome: 'updated', orderId: order.id, status }
}

// ── Status derivation ────────────────────────────────────────────────────────

interface DerivedStatus {
  status:          PrintOrderStatus
  carrier?:        string
  trackingNumber?: string
  trackingUrl?:    string
  shipments: Array<{
    id:             string
    carrier:        string
    trackingNumber?: string
    trackingUrl?:   string
    dispatchDate?:  string
    status:         string
  }>
}

function deriveStatus(
  order:         PrintOrderRow,
  prodigiOrder:  OrderResponse['order'],
): DerivedStatus | null {
  const stage    = prodigiOrder.status?.stage ?? ''
  const details  = prodigiOrder.status?.details
  const shipments = prodigiOrder.shipments ?? []

  const shipmentRecords = shipments.map(s => ({
    id:             s.id,
    carrier:        [s.carrier?.name, s.carrier?.service].filter(Boolean).join(' '),
    trackingNumber: s.tracking?.number,
    trackingUrl:    s.tracking?.url,
    dispatchDate:   s.dispatchDate,
    status:         s.status,
  }))

  // Any shipment with a tracking number → shipped, using the first one's details.
  const withTracking = shipments.find(s => s.tracking?.number)
  if (withTracking && ['placed', 'in_production'].includes(order.status)) {
    return {
      status:        'shipped',
      carrier:       [withTracking.carrier?.name, withTracking.carrier?.service]
                       .filter(Boolean).join(' ') || undefined,
      trackingNumber: withTracking.tracking!.number,
      trackingUrl:   withTracking.tracking!.url,
      shipments:     shipmentRecords,
    }
  }

  // Prodigi marks stage 'Complete' when all items are fulfilled. We treat this as
  // shipped (never delivered) even if no tracking number arrived yet — this covers
  // the rare case where tracking is not available from the carrier.
  if (stage === 'Complete' && ['placed', 'in_production'].includes(order.status)) {
    return { status: 'shipped', shipments: shipmentRecords }
  }

  // Cancelled: notify admin.
  if (stage === 'Cancelled' && order.status !== 'cancelled') {
    return { status: 'cancelled', shipments: shipmentRecords }
  }

  // In production: production allocation is confirmed.
  if (stage === 'InProgress' && order.status === 'placed') {
    const alloc  = details?.allocateProductionLocation
    const inProd = details?.inProduction
    if (alloc === 'Complete' || inProd === 'InProgress' || inProd === 'Complete') {
      return { status: 'in_production', shipments: shipmentRecords }
    }
  }

  return null
}

// ── Admin cancellation notification ─────────────────────────────────────────

async function notifyAdminCancellation(
  order:        PrintOrderRow,
  prodigiOrder: OrderResponse['order'],
): Promise<void> {
  const to = process.env.SUPPORT_TO_EMAIL
  if (!to) return

  const issuesText = JSON.stringify(prodigiOrder.status?.issues ?? [])
  const ref        = order.prodigi_merchant_ref || order.id
  const content = {
    subject: `Print order cancelled by Prodigi · ${ref}`,
    text: [
      `Prodigi has cancelled order ${ref}.`,
      '',
      `Prodigi order: ${prodigiOrder.id}`,
      `Stage: ${prodigiOrder.status?.stage ?? 'unknown'}`,
      `Issues: ${issuesText}`,
      '',
      `Customer: ${order.customer_email}`,
      `Total paid: $${(order.retail_total_cents / 100).toFixed(2)}`,
    ].join('\n'),
    html: [
      `<p>Prodigi cancelled order <strong>${esc(ref)}</strong>.</p>`,
      `<p>Prodigi order: ${esc(prodigiOrder.id)}<br>`,
      `Stage: ${esc(prodigiOrder.status?.stage ?? 'unknown')}<br>`,
      `Issues: <code>${esc(issuesText)}</code></p>`,
      `<p>Customer: ${esc(order.customer_email)}<br>`,
      `Total paid: $${(order.retail_total_cents / 100).toFixed(2)}</p>`,
    ].join(''),
  }

  // event_key is scoped to the Prodigi order id so a re-delivery of the same
  // cancellation callback is a no-op in print_order_notifications.
  await deliverPrintEmail(
    order,
    'studio',
    `prodigi_cancelled/${prodigiOrder.id}`,
    to,
    content,
  )
}

function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]!)
}

// ── Reconciliation ───────────────────────────────────────────────────────────

/**
 * Scans 'placed' and 'in_production' orders that have not been synced recently
 * and pulls their current status from Prodigi. Called from the asset poller cron
 * so missed callbacks are caught automatically.
 *
 * olderThanMinutes: only fetch orders whose last sync is older than this.
 *   Default 60 — avoids hammering Prodigi when a healthy callback stream is in
 *   place and reduces noise in the reconciliation log.
 */
export async function reconcileOutstandingOrders(
  opts: { limit?: number; olderThanMinutes?: number } = {},
): Promise<{ synced: number; unchanged: number; errors: number }> {
  const limit      = opts.limit ?? 20
  const ageMinutes = opts.olderThanMinutes ?? 60
  const cutoff     = new Date(Date.now() - ageMinutes * 60_000).toISOString()

  const { data: orders, error } = await db
    .from('print_orders')
    .select('id, prodigi_order_id, prodigi_last_synced_at')
    .in('status', ['placed', 'in_production'])
    .not('prodigi_order_id', 'is', null)
    .or(`prodigi_last_synced_at.is.null,prodigi_last_synced_at.lt.${cutoff}`)
    .order('prodigi_last_synced_at', { ascending: true, nullsFirst: true })
    .limit(limit)

  if (error) {
    console.error('[prodigi-sync] reconcile query failed:', error.message)
    return { synced: 0, unchanged: 0, errors: 1 }
  }

  let synced = 0, unchanged = 0, errors = 0
  for (const o of orders ?? []) {
    if (!o.prodigi_order_id) continue
    const result = await syncProdigiOrder(o.prodigi_order_id)
    if (result.outcome === 'updated')   synced++
    else if (result.outcome === 'unchanged') unchanged++
    else errors++
  }

  return { synced, unchanged, errors }
}
