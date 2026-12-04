// lib/v1/gift/receipt.ts
//
// WHAT A PAID GIFT ORDER SAYS ABOUT ITSELF, once: the confirmation screen and the confirmation email both read this.
// Everything comes from the order as it was sold (the frozen product on each line) and the order's own lifecycle. There is no delivery
// date here because nothing the print partner sends us contains one before dispatch; tracking arrives with the shipping notice.

import { EFFECTS } from '../portraits/effect-registry'
import petsDiscovery from '../pets/pets-discovery-data.json'
import { GROUPS_EFFECTS } from '../groups/groups-effects'
import { allProducts } from '../print/catalog'
import type { OrderInfo, SessionRec } from './store'
import type { OrderReceipt, ReceiptStage } from './types'

/** The number a customer quotes to us. Derived from the order's own id, so it needs no column and never changes. */
export const orderNumber = (orderId: string) => 'LIT-' + orderId.replace(/[^0-9a-z]/gi, '').slice(0, 8).toUpperCase()

const words = (id: string) => id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

/** The effect's customer-facing name, from the series' own catalog. */
export function effectName(series: string | null | undefined, id: string | null | undefined): string {
  if (!id) return ''
  const found = series === 'groups' ? (GROUPS_EFFECTS as Record<string, { label?: string }>)[id]?.label
    : series === 'pets' ? (petsDiscovery.effects as Array<{ id: string; label?: string }>).find(e => e.id === id)?.label
    : EFFECTS.find(e => e.id === id)?.label
  return found || words(id)
}

/** Where the order stands after payment. Payment confirmed is not submission, and submission is not manufacturing. */
export function receiptStage(rec: Pick<SessionRec, 'refunded_at' | 'refund_requested_at'>, status: string): ReceiptStage {
  if (rec.refunded_at) return 'refunded'
  if (rec.refund_requested_at) return 'refund_requested'
  if (status === 'cancelled') return 'cancelled'
  if (status === 'placed') return 'submitted'
  if (status === 'in_production' || status === 'shipped' || status === 'delivered') return status
  if (status === 'withheld' || status === 'error') return 'on_hold'
  return 'not_submitted'
}

export const STAGE_TEXT: Record<ReceiptStage, string> = {
  not_submitted: 'Not yet submitted to our print partner',
  submitted: 'Submitted to our print partner',
  in_production: 'In production',
  shipped: 'Shipped',
  delivered: 'Delivered',
  on_hold: 'Not yet submitted: our studio is reviewing it',
  refund_requested: 'Refund requested: production is paused',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
}

export const DELIVERY_TEXT = 'Not yet available. Tracking details follow when your order ships.'

export function orderReceipt(rec: SessionRec, order: OrderInfo, effectId: string | null | undefined): OrderReceipt {
  const effect = effectName(rec.series, effectId)
  const catalog = allProducts()
  const items = order.items.map(i => {
    const frozen = (i.frozen as { product?: { familyLabel?: string; label?: string; attributes?: Record<string, string> } } | undefined)?.product
    const p = frozen ?? catalog.find(x => x.sku === i.sku)
    const a = p?.attributes ?? {}
    const detail = [p?.label, a.color && words(a.color) + ' frame', a.wrap && words(a.wrap.replace(/wrap$/i, ' wrap').trim())].filter(Boolean).join(' · ')
    return { lineId: i.renderId.split(':').at(-1) ?? i.renderId, name: p?.familyLabel || 'Your gift', detail, effect, copies: i.copies, retailCents: i.retailCents, sku: i.sku }
  })
  const subtotalCents = items.reduce((n, i) => n + i.retailCents * i.copies, 0)
  return {
    orderNumber: orderNumber(order.id), fulfilmentReference: order.prodigi_order_id ?? null, paidAt: order.paid_at!, email: order.customer_email ?? null,
    shippingAddress: (order.shipping_address ?? null) as Record<string, unknown> | null, shippingMethod: order.shipping_method ?? null,
    items, subtotalCents, shippingCents: order.retail_shipping_cents, taxCents: Math.max(0, order.retail_total_cents - subtotalCents - order.retail_shipping_cents), totalCents: order.retail_total_cents,
    stage: receiptStage(rec, order.status), stageText: STAGE_TEXT[receiptStage(rec, order.status)], deliveryText: DELIVERY_TEXT,
    confirmationEmail: 'not_sent',
  }
}
