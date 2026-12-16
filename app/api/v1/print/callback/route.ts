// app/api/v1/print/callback/route.ts
//
// POST /api/v1/print/callback?secret=<PRODIGI_CALLBACK_SECRET>
//
// Receives Prodigi order-status callbacks. The body is treated as a hint only;
// all state changes are driven by an authenticated Prodigi API re-verification
// (syncProdigiOrder → getOrder), never by the callback payload alone.
//
// SECURITY
//   A shared secret in the URL (?secret=…) prevents random internet traffic from
//   triggering API calls. The primary trust boundary is the Prodigi API key used
//   inside syncProdigiOrder: even a forged or replayed callback can only prompt a
//   re-read of an order whose id it already knows.
//
//   PRODIGI_CALLBACK_SECRET is required. When absent the endpoint returns 200 and
//   does nothing — a misconfigured deployment must not refuse callbacks in a way
//   that causes Prodigi to retry indefinitely, nor must it process them blindly.
//
// IDEMPOTENCY
//   Calling this endpoint multiple times for the same order state is safe:
//   - updateShipping does UPDATE WHERE prodigi_order_id, so repeated writes are
//     no-ops when the value has not changed.
//   - print_order_notifications has a (order_id, event_key) PK that prevents
//     duplicate emails.
//
// PRODIGI CALLBACK FORMATS (v4)
//   Prodigi documents two body shapes. extractOrderId handles both:
//     CloudEvents:  { subject: 'ord_xxx', ... }
//     Simple JSON:  { data: { order: { id: 'ord_xxx' } } }
//                   { data: { orderId: 'ord_xxx' } }
//                   { orderId: 'ord_xxx' }
//                   { order: { id: 'ord_xxx' } }
//
// DASHBOARD CONFIGURATION (Prodigi dashboard → Settings → Callbacks)
//   URL: https://litenco.com/api/v1/print/callback?secret=<PRODIGI_CALLBACK_SECRET>
//   This URL is also set per-order via callbackUrl in fulfillment.ts as a failsafe.
//
// ENVIRONMENT VARIABLES
//   PRODIGI_CALLBACK_SECRET — required; random string shared with Prodigi dashboard

import { NextResponse } from 'next/server'
import { syncProdigiOrder } from '@/lib/v1/print/prodigi-sync'

export const runtime = 'nodejs'

export async function POST(req: Request): Promise<Response> {
  const url    = new URL(req.url)
  const secret = process.env.PRODIGI_CALLBACK_SECRET

  if (!secret) {
    // Misconfigured: accept so Prodigi does not enter an infinite retry loop,
    // but do nothing — an unguarded deployment must not update customer records.
    console.error('[prodigi-callback] PRODIGI_CALLBACK_SECRET not set — ignoring callback')
    return NextResponse.json({ received: true, skipped: 'unconfigured' })
  }

  if (url.searchParams.get('secret') !== secret) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try { body = await req.json() } catch { body = null }

  const prodigiOrderId = extractOrderId(body)
  if (!prodigiOrderId) {
    // 200 so Prodigi does not retry a payload whose format we do not recognise.
    console.warn('[prodigi-callback] could not extract order id from payload:',
      JSON.stringify(body)?.slice(0, 300))
    return NextResponse.json({ received: true, skipped: 'no_order_id' })
  }

  // Re-verify via authenticated Prodigi API, then update DB and fire emails.
  const result = await syncProdigiOrder(prodigiOrderId)
  console.log('[prodigi-callback]', prodigiOrderId, result.outcome)

  return NextResponse.json({ received: true, ...result })
}

/**
 * Extracts a Prodigi order id (ord_…) from the various payload formats Prodigi
 * may send. The function is defensive: it never throws and returns null when no
 * recognisable id is found.
 */
export function extractOrderId(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>

  const isOrderId = (v: unknown): v is string =>
    typeof v === 'string' && v.startsWith('ord_')

  // CloudEvents: subject = 'ord_xxx'
  if (isOrderId(b.subject)) return b.subject

  // Nested: data.order.id or data.orderId
  const data = b.data
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    const inner = d.order
    if (inner && typeof inner === 'object') {
      const id = (inner as Record<string, unknown>).id
      if (isOrderId(id)) return id
    }
    if (isOrderId(d.orderId)) return d.orderId
  }

  // Top-level: orderId or order.id
  if (isOrderId(b.orderId)) return b.orderId
  const order = b.order
  if (order && typeof order === 'object') {
    const id = (order as Record<string, unknown>).id
    if (isOrderId(id)) return id
  }

  return null
}
