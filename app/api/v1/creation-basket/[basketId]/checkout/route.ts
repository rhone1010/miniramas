// app/api/v1/creation-basket/[basketId]/checkout/route.ts
//
// POST — create a Stripe Checkout session for a completed mixed-cabinet basket.
//
// Body:
//   { returnUrl: string }   // success → ?paid=1&orderId=…, cancel → ?canceled=1&orderId=…
//
// Response:
//   { url: string, orderId: string }
//
// The basket must be 'open' and have at least one line. The server computes
// or reuses a valid quote; if the quote is expired a fresh one is computed
// automatically. The basket is flipped to 'checked_out' so a second concurrent
// request fails gracefully (basket_not_open).
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse }     from 'next/server'
import { getUser }                       from '@/lib/store/auth'
import { createCreationCheckout }        from '@/lib/store/creation-checkout'

const CHECKOUT_BAD_REQUEST = [
  'creation_checkout_basket_not_open',
  'creation_checkout_empty_basket',
  'creation_checkout_no_quote',
  'creation_checkout_quote_expired',
  'creation_checkout_zero_line_amount',
]

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ basketId: string }> },
) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })

  const { basketId } = await params

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const returnUrl = typeof body.returnUrl === 'string' ? body.returnUrl.trim() : ''
  if (!returnUrl) return NextResponse.json({ error: 'return_url_required' }, { status: 400 })

  try {
    const result = await createCreationCheckout({
      basketId,
      userId:    user.id,
      returnUrl,
    })
    return NextResponse.json({ url: result.checkoutUrl, orderId: result.orderId })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[api/v1/creation-basket/checkout POST] failed', msg)
    if (msg.startsWith('creation_basket_not_found')) {
      return NextResponse.json({ error: msg }, { status: 404 })
    }
    if (CHECKOUT_BAD_REQUEST.some((p) => msg.startsWith(p))) {
      return NextResponse.json({ error: msg }, { status: 400 })
    }
    return NextResponse.json({ error: 'creation_checkout_failed', message: msg }, { status: 500 })
  }
}
