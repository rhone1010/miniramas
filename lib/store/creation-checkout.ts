// lib/store/creation-checkout.ts
//
// Stripe Checkout session for the Rev 16 mixed-cabinet creation basket.
//
// A single Stripe session covers all lines in one basket. Each line becomes a
// Stripe line_item with price_data whose unit_amount is the server-authoritative
// net amount from the creation_quotes row (discount already embedded in the net).
// No Stripe coupons or promotion codes are used.
//
// Lifecycle:
//   1. Validate basket is open and owned by the requesting user.
//   2. Fetch or compute quote; assert it is not expired.
//   3. Create Stripe Checkout session (kind=mixed_creation_basket in metadata).
//   4. Create creation_orders row (payment_status='pending') with real session id.
//   5. Mark basket 'checked_out'.
//   6. Return { checkoutUrl, orderId }.
//
// If step 4 fails (DB write after Stripe call), the session exists with no
// order row — the webhook will not find it, so no creations will be activated.
// Recovery: an admin can manually insert the order row using the session id
// from Stripe. This is consistent with the existing purchase pattern.
//
// The webhook handler sees kind=mixed_creation_basket and calls
// fulfillCreationOrder, which flips payment_status to 'paid', marks the basket
// 'paid', and calls activateCreationBatch to fan out job rows.

import crypto from 'crypto'
import { getStripe, getAppUrl }   from './stripe'
import { createBrandedSession }   from './stripe-branding'
import { supabaseAdmin }          from '@/lib/supabase'
import {
  getBasketWithQuote,
  markBasketCheckedOut,
  markBasketPaid,
} from './creation-basket'
import { activateCreationBatch }  from './creation-batch'
import { isQuoteExpired }         from './creation-quote'
import type { CreationQuote }     from './creation-types'

export const CREATION_BASKET_KIND = 'mixed_creation_basket'

// ── createCreationCheckout ────────────────────────────────────────────────────

export interface CreateCreationCheckoutArgs {
  basketId:  string
  userId:    string
  returnUrl: string
}

export interface CreateCreationCheckoutResult {
  checkoutUrl: string
  orderId:     string
}

export async function createCreationCheckout(
  args: CreateCreationCheckoutArgs,
): Promise<CreateCreationCheckoutResult> {
  // ── 1. Basket with quote ──────────────────────────────────────────────────
  const basket = await getBasketWithQuote({ basketId: args.basketId, ownerId: args.userId })
  if (basket.status !== 'open') {
    throw new Error(`creation_checkout_basket_not_open: ${basket.status}`)
  }
  if (basket.lines.length === 0) {
    throw new Error('creation_checkout_empty_basket')
  }
  if (!basket.quote) {
    throw new Error('creation_checkout_no_quote')
  }
  if (isQuoteExpired(basket.quote)) {
    throw new Error('creation_checkout_quote_expired')
  }

  const quote: CreationQuote = basket.quote

  // ── 2. Build Stripe line items from quote ─────────────────────────────────
  const netByLineId = new Map<string, number>()
  for (const la of quote.lineAmounts) {
    netByLineId.set(la.lineId, la.netMinor)
  }

  const stripeLineItems = basket.lines.map((line) => {
    const netMinor = netByLineId.get(line.id)
    if (netMinor === undefined || netMinor <= 0) {
      throw new Error(`creation_checkout_zero_line_amount: lineId=${line.id}`)
    }
    return {
      price_data: {
        currency:     basket.currency.toLowerCase(),
        unit_amount:  netMinor,
        product_data: {
          name: `${line.cabinetId} · ${line.effectId}`,
          metadata: {
            lineId:    line.id,
            cabinetId: line.cabinetId,
            effectId:  line.effectId,
          },
        },
      },
      quantity: 1,
    }
  })

  // ── 3. Stripe Checkout session ────────────────────────────────────────────
  const orderId = crypto.randomUUID()
  const stripe  = getStripe()
  const session = await createBrandedSession(stripe, {
    mode:       'payment',
    line_items:  stripeLineItems,
    success_url: `${args.returnUrl}?paid=1&orderId=${orderId}`,
    cancel_url:  `${args.returnUrl}?canceled=1&orderId=${orderId}`,
    metadata: {
      kind:      CREATION_BASKET_KIND,
      orderId,
      basketId:  args.basketId,
      userId:    args.userId,
      quoteId:   quote.id,
    },
  })
  if (!session.url) throw new Error('creation_checkout_stripe_missing_url')

  // ── 4. Create creation_orders row ─────────────────────────────────────────
  const { error: orderErr } = await supabaseAdmin
    .from('creation_orders')
    .insert({
      id:                orderId,
      owner_id:          args.userId,
      basket_id:         args.basketId,
      quote_snapshot:    quote as any,
      stripe_session_id: session.id,
      payment_status:    'pending',
    })
  if (orderErr) {
    // Log but don't throw — the Stripe session already exists. The user can
    // proceed to payment; if the webhook fires before the row is present it
    // will return a retriable 500 and Stripe will retry.
    console.error(
      `[createCreationCheckout] order insert failed for session=${session.id}:`,
      orderErr.message,
    )
  }

  // ── 5. Mark basket checked_out ────────────────────────────────────────────
  await markBasketCheckedOut(args.basketId)

  return { checkoutUrl: session.url, orderId }
}

// ── fulfillCreationOrder ──────────────────────────────────────────────────────
//
// Called by the webhook handler after confirmed payment.
// Flips order → 'paid', basket → 'paid', then fans out creation jobs.
// Idempotent: safe to call twice for the same session.

export async function fulfillCreationOrder(args: {
  stripeSessionId: string
  stripeChargeId:  string
}): Promise<void> {
  const { data: order, error: readErr } = await supabaseAdmin
    .from('creation_orders')
    .select('id, basket_id, payment_status')
    .eq('stripe_session_id', args.stripeSessionId)
    .maybeSingle()
  if (readErr) throw new Error(`creation_fulfill_read_failed: ${readErr.message}`)
  if (!order) throw new Error(`creation_fulfill_order_not_found: ${args.stripeSessionId}`)
  if (order.payment_status === 'paid') return  // idempotent — webhook replay

  const { error: flipErr } = await supabaseAdmin
    .from('creation_orders')
    .update({
      payment_status:   'paid',
      stripe_charge_id: args.stripeChargeId,
      paid_at:          new Date().toISOString(),
    })
    .eq('id', order.id)
    .eq('payment_status', 'pending')
  if (flipErr) throw new Error(`creation_fulfill_flip_failed: ${flipErr.message}`)

  if (order.basket_id) {
    await markBasketPaid(order.basket_id)
  }

  await activateCreationBatch(order.id)
}
