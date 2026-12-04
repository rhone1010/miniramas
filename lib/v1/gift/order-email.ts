// lib/v1/gift/order-email.ts
//
// THE GIFT ORDER CONFIRMATION, through the existing print-order email channel (print/order-email.ts: Resend, one durable send claim per
// order and event in print_order_notifications). It is sent when payment is confirmed, by whichever of the webhook and the browser
// gets there first, and is never sent twice. It says what is true then: paid, and not yet submitted to the print partner.

import { supabaseAdmin } from '@/lib/supabase'
import { deliverPrintEmail } from '../print/order-email'
import { orderReceipt } from './receipt'
import type { GiftStore } from './store'
import type { GiftStorage } from './service'
import type { OrderReceipt } from './types'

export const GIFT_CONFIRMATION_EVENT = 'gift-confirmation'

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const money = (n: number) => '$' + (n / 100).toFixed(2)
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })

export function giftEmailContent(r: OrderReceipt, links: { origin: string; sessionId: string }, art: Array<string | null>) {
  const view = `${links.origin}/gift-wizard.next.html?sessionId=${encodeURIComponent(links.sessionId)}`
  const concierge = `${links.origin}/help#concierge`
  const a = (r.shippingAddress ?? {}) as Record<string, string | undefined>
  const to = [a.name, a.line1, a.line2, [a.city, a.state, a.postcode].filter(Boolean).join(', '), a.countryCode].filter(Boolean) as string[]
  const lines = r.items.map(i => ({ title: i.name, meta: [i.detail, i.effect, `Quantity ${i.copies}`].filter(Boolean).join(' · '), price: money(i.retailCents * i.copies), unit: i.copies > 1 ? ` (${money(i.retailCents)} each)` : '' }))
  const totals: Array<[string, string]> = [['Products', money(r.subtotalCents)], ['Shipping', money(r.shippingCents)], ['Tax', money(r.taxCents)], ['Total paid', money(r.totalCents)]]
  const refs = `Order ${r.orderNumber}${r.fulfilmentReference ? ` · Print partner reference ${r.fulfilmentReference}` : ''}`
  const support = [
    ['Artwork and digital assistance', 'Incorrect effect or source photograph, digital image quality, downloads.', `LITEN Concierge: ${concierge}`],
    ['Printing, shipping and delivery', 'Printing or material defects, damaged or missing shipments. Contact us and we take it up with our print partner. Keep the packaging; photographs will be needed.', `Open your order and choose Physical order support: ${view}`],
  ] as const
  const text = [
    'Thank you. Your payment is confirmed.', refs, `Order date: ${day(r.paidAt)}`, `Current status: ${r.stageText}`, '',
    ...lines.map(l => `${l.title}\n${l.meta}\n${l.price}${l.unit}`), '',
    ...totals.map(([k, v]) => `${k}: ${v}`), '', 'Shipping to', ...to, `Shipping method: ${r.shippingMethod ?? 'Not recorded'}`, `Estimated delivery: ${r.deliveryText}`, '',
    ...support.map(s => `${s[0]}\n${s[1]}\n${s[2]}`), '', `View your order: ${view}`,
  ].join('\n')
  const cell = 'padding:4px 0;font:14px Arial,sans-serif;color:#352a22'
  const html = `<div style="background:#f2ede3;padding:24px"><div style="max-width:560px;margin:0 auto;background:#fbf8f1;border:1px solid #c9ad7a;border-radius:8px;padding:28px;color:#352a22;font:14px/1.5 Arial,sans-serif">
<p style="margin:0;font:22px Georgia,serif;color:#3d4a38">LITEN &amp; Co.</p>
<h1 style="font:400 28px Georgia,serif;color:#3d4a38;margin:18px 0 4px">Thank you. Your payment is confirmed.</h1>
<p style="margin:0">${esc(refs)}<br>Order date: ${esc(day(r.paidAt))}<br>Current status: <strong>${esc(r.stageText)}</strong></p>
${r.items.map((i, n) => `<table role="presentation" style="width:100%;border-top:1px solid #dccba8;margin-top:18px"><tr>${art[n] ? `<td style="width:132px;padding:14px 14px 0 0;vertical-align:top"><img src="${esc(art[n])}" alt="${esc(i.effect || i.name)}" width="120" style="border-radius:4px;display:block"></td>` : ''}<td style="padding-top:14px;vertical-align:top"><div style="font:19px Georgia,serif">${esc(lines[n].title)}</div><div>${esc(lines[n].meta)}</div><div>${esc(lines[n].price + lines[n].unit)}</div></td></tr></table>`).join('')}
<table role="presentation" style="width:100%;border-top:1px solid #dccba8;margin-top:18px">${totals.map(([k, v], n) => `<tr><td style="${cell}${n === 3 ? ';font-weight:bold' : ''}">${k}</td><td style="${cell};text-align:right${n === 3 ? ';font-weight:bold' : ''}">${v}</td></tr>`).join('')}</table>
<h2 style="font:400 19px Georgia,serif;color:#3d4a38;margin:20px 0 4px">Shipping to</h2><p style="margin:0">${to.map(esc).join('<br>')}</p>
<p>Shipping method: ${esc(r.shippingMethod ?? 'Not recorded')}<br>Estimated delivery: ${esc(r.deliveryText)}</p>
${support.map((s, n) => `<h2 style="font:400 17px Georgia,serif;color:#3d4a38;margin:18px 0 2px">${s[0]}</h2><p style="margin:0">${esc(s[1])}<br><a href="${esc(n ? view : concierge)}" style="color:#3d4a38">${n ? 'Physical order support' : 'Contact Concierge'}</a></p>`).join('')}
<p style="margin:24px 0 0"><a href="${esc(view)}" style="background:#3d4a38;color:#f2ede3;padding:12px 20px;border-radius:6px;text-decoration:none">View your order</a></p></div></div>`
  return { subject: `Payment confirmed · Order ${r.orderNumber}`, text, html }
}

/** Where links in a gift email lead. */
export const giftOrigin = (env: Record<string, string | undefined> = process.env) =>
  env.VERCEL_ENV === 'preview' ? 'https://miniramas-desktop-preview-litenco.vercel.app' : env.APP_URL || 'https://litenco.com'

/** Sends (or confirms already sent) the confirmation of a paid order. Never throws: a mail failure must not fail payment confirmation. */
export async function sendGiftConfirmation(deps: { store: GiftStore; storage: GiftStorage; send?: typeof deliverPrintEmail }, sessionId: string, userId: string): Promise<boolean> {
  try {
    const rec = await deps.store.getSession(sessionId, userId)
    const order = rec?.order_id ? await deps.store.getOrder(rec.order_id) : null
    if (!rec || !order?.paid_at || !order.customer_email) return false
    const previews = (await deps.store.listBatches(rec.id)).flatMap(b => b.previews)
    const effectId = previews.find(p => p.id === rec.artwork_preview_id)?.effect_id
    const compositions = await deps.store.listCompositions(rec.id)
    const art = await Promise.all(order.items.map(async i => {
      const pin = (i.frozen as { composition?: { compositionId?: string } } | undefined)?.composition?.compositionId
      const lineId = i.renderId.split(':').at(-1)
      const c = compositions.find(x => x.id === pin) ?? compositions.find(x => x.line_id === lineId && x.status === 'approved')
      const path = c?.preview_path ?? previews.find(p => p.id === rec.artwork_preview_id)?.preview_path
      return path ? deps.storage.signedUrl(path, 604800).catch(() => null) : null
    }))
    const content = giftEmailContent(orderReceipt(rec, order, effectId), { origin: giftOrigin(), sessionId: rec.id }, art)
    return await (deps.send ?? deliverPrintEmail)({ id: order.id }, 'paid', GIFT_CONFIRMATION_EVENT, order.customer_email, content)
  } catch (e) {
    console.error('[gift/confirmation-email]', e instanceof Error ? e.message : 'failed')
    return false
  }
}

/** What the email service has actually said about this order's confirmation. 'sent' only when it accepted the message. */
export async function giftConfirmationStatus(orderId: string, db: any = supabaseAdmin): Promise<OrderReceipt['confirmationEmail']> {
  const { data, error } = await db.from('print_order_notifications').select('status').eq('order_id', orderId).eq('event_key', GIFT_CONFIRMATION_EVENT).maybeSingle()
  if (error || !data) return 'not_sent'
  return data.status === 'accepted' ? 'sent' : data.status === 'pending' || data.status === 'sending' ? 'sending' : 'not_sent'
}
