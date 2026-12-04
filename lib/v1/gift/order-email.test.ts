// A paid gift order as the customer is told about it: the receipt, the confirmation email, and when the email may be called sent.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sharp from 'sharp'
import { createHash, randomUUID } from 'node:crypto'
import { sendGiftConfirmation } from './order-email'
import { createGiftCheckout, confirmGiftOrder, DISCLOSURE, type GiftOrderDeps, type PrintOrdersPort } from './orders'
import { createSession, setLines, getSessionView, type GiftDeps } from './service'
import { memoryGiftStore } from './store'
import { generateMaster } from './real'
import { liveEffectIds } from './effects'
import { chooseEffect, startGeneration, acceptGeneration, gridOf } from './generations'
import { approveComposition, correctLine, ensureCompositions, finalizeOrder, releaseOrder } from './compose'
import { loadApprovedCompositionWith } from './print-source'
import { getProduct } from '../print/catalog'

const U1 = '10000000-0000-4000-8000-000000000001'
const ADDRESS = { name: 'Ada Lovelace', line1: '1 Main St', city: 'Sonoma', state: 'CA', postcode: '95476', countryCode: 'us' }
const BODY = { email: 'ada@example.test', shippingAddress: ADDRESS, disclosureAccepted: true as const, disclosureVersion: DISCLOSURE.version, returnPath: '/gift-wizard' as const }
const key = (n: number | string) => `gen-key-${String(n).padStart(4, '0')}`
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const photo = async () => (await sharp({ create: { width: 600, height: 600, channels: 3, background: '#a33' } }).jpeg().toBuffer()).toString('base64')

/** A real picture (a gradient with detail, so any extension or resample would change pixels) at a requested ratio, slightly off like a model's output. */
async function modelImage(aspect: string, seed = 1) {
  const [a, b] = aspect.split(':').map(Number), h = 1200, w = Math.round(h * (a / b) * 1.006)
  const raw = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 3; raw[o] = (x * 255 / w + seed * 7) & 255; raw[o + 1] = (y * 255 / h) & 255; raw[o + 2] = ((x ^ y) + seed) & 255 }
  return (await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer()).toString('base64')
}
let seed = 0
function rig() {
  const store = memoryGiftStore(), files = new Map<string, Buffer>(), calls: Array<{ body: Record<string, any> }> = []
  const state = { fail: false }
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)); calls.push({ body })
    if (state.fail) return { ok: true, status: 200, json: async () => ({ result: { ok: false, fatal_error: 'nb2_failed' } }) } as Response
    const asp = body.mug_panorama ? '21:9' : body.output_aspect_ratio ?? body.aspect_ratio ?? body.format ?? '1:1'          // the generators ask NB2.1 for 21:9 whatever framing a Groups route is given
    return { ok: true, status: 200, json: async () => ({ result: { ok: true, image_b64: await modelImage(asp, ++seed), passed: true, attempts: [{ passed: true, pass_reason: 'pass' }] } }) } as Response
  })
  const gift: GiftDeps = {
    store, generate: generateMaster, compose: vi.fn() as any, watermark: async b64 => sharp(Buffer.from(b64, 'base64')).jpeg().toBuffer(),
    storage: { put: async (p, b) => { files.set(p, b) }, get: async p => files.get(p) ?? null, remove: async ps => { for (const p of ps) files.delete(p) }, signedUrl: async p => 'https://signed.test/' + p, list: async d => [...files.keys()].filter(k => k.startsWith(d)) },
    analyze: async () => ({ status: 'supported', series: 'portraits', peopleCount: null }), kick: vi.fn(async () => ({})),
  } as GiftDeps
  const sessions = new Map<string, any>(); let n = 0
  const stripe: any = { checkout: { sessions: {
    create: vi.fn(async (p: any) => { const id = 'cs_test_gift' + String(++n).padStart(8, '0'); const s = { id, status: 'open', client_secret: 'secret_' + id, payment_status: 'unpaid', mode: 'payment', currency: 'usd', metadata: p.metadata, params: p, amount_total: p.line_items.reduce((t: number, l: any) => t + l.price_data.unit_amount * l.quantity, 0), payment_intent: null }; sessions.set(id, s); return s }),
    retrieve: vi.fn(async (id: string) => sessions.get(id)), expire: vi.fn(async (id: string) => { sessions.get(id).status = 'expired' }),
    listLineItems: vi.fn(async (id: string) => ({ has_more: false, data: sessions.get(id).params.line_items.map((l: any) => ({ amount_total: l.price_data.unit_amount * l.quantity })) })),
  } } }
  const printOrders: PrintOrdersPort = {
    async create(i) { const id = randomUUID(); store.orders.set(id, { id, status: 'created', paid_at: null, stripe_session_id: i.stripeSessionId, stripe_payment_intent: null, retail_total_cents: i.retailTotalCents, retail_shipping_cents: i.retailShippingCents, items: i.items as any, prodigi_order_id: null, placed_at: null, customer_email: i.customerEmail, shipping_address: i.shippingAddress as any, shipping_method: i.shippingMethod, prodigi_merchant_ref: i.prodigiMerchantRef } as any); return { id } },
    async updateUnpaid(orderId, i) { const o = store.orders.get(orderId)!; if (o.status !== 'created') return false; Object.assign(o, { stripe_session_id: i.stripeSessionId, items: i.items as any, retail_shipping_cents: i.retailShippingCents, retail_total_cents: i.retailTotalCents }); return true },
  }
  const deps: GiftOrderDeps & { gift: GiftDeps } = { store, stripe, printOrders, quote: vi.fn(async () => ({ outcome: 'Ok', quotes: [{ costSummary: { shipping: { amount: '6.85', currency: 'USD' } } }] }) as any), canFulfil: vi.fn(async () => true), publishableKey: 'pk_test_x', gift }
  const pay = (id: string) => { const s = sessions.get(id); s.payment_status = 'paid'; s.status = 'complete'; s.payment_intent = 'pi_test_1' }
  return { gift, store, files, calls, state, fetchMock, deps, pay, stripe }
}
type R = ReturnType<typeof rig>
const checkout = (r: R, sid: string) => createGiftCheckout(r.deps, { user: { id: U1 }, sessionId: sid, origin: 'https://x.test', body: BODY })

/** Two accepted pictures (2:3 and 1:1) bound to two lines. */
async function cart(r: R, flow = true) {
  void flow
  const v = await createSession(r.gift, { userId: U1, imageB64: await photo() }); const sid = v.sessionId
  await chooseEffect(r.gift, U1, sid, liveEffectIds('portraits')[0])
  const tall = (await startGeneration(r.gift, U1, sid, { productId: 'fine_art:12x18', idempotencyKey: key(1) })).generation
  const sq = (await startGeneration(r.gift, U1, sid, { productId: 'canvas:12x12', idempotencyKey: key(2) })).generation
  await acceptGeneration(r.gift, U1, sid, tall.generationId); await acceptGeneration(r.gift, U1, sid, sq.generationId)
  const view = await setLines(r.gift, U1, sid, [{ lineId: 'a', productId: 'fine_art:12x18', copies: 1, generationId: tall.generationId }, { lineId: 'b', productId: 'canvas:12x12', copies: 2, generationId: sq.generationId }])
  return { sid, tall, sq, view }
}
async function pay(r: R, sid: string) {
  const out = await checkout(r, sid); r.pay(out.stripeSessionId); await confirmGiftOrder(r.deps, out.stripeSessionId, U1)
  return [...r.store.orders.values()][0]
}
let saved: Record<string, string | undefined>
beforeEach(() => { saved = { APP_URL: process.env.APP_URL, CRON_SECRET: process.env.CRON_SECRET, VERCEL_ENV: process.env.VERCEL_ENV, GIFT_NEW_SESSION_FLOW: process.env.GIFT_NEW_SESSION_FLOW }; process.env.APP_URL = 'https://app.test'; process.env.CRON_SECRET = 'cron-test-secret'; delete process.env.VERCEL_ENV; process.env.GIFT_NEW_SESSION_FLOW = 'generations' })
afterEach(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }; vi.unstubAllGlobals() })

describe('order confirmation', () => {
  it('sends one confirmation on payment, with the order as sold and no delivery date; the receipt claims only what the email service recorded', async () => {
    const r = rig(); vi.stubGlobal('fetch', r.fetchMock)
    const { sid } = await cart(r)
    const out = await checkout(r, sid); r.pay(out.stripeSessionId)
    const sent: any[] = []
    const send = vi.fn(async (_o: any, _k: any, _e: string, to: string, content: any) => { sent.push({ to, ...content }); return true })
    await confirmGiftOrder({ stripe: r.stripe, store: r.store, notify: (s, u) => sendGiftConfirmation({ store: r.store, storage: r.gift.storage, send }, s, u) }, out.stripeSessionId, U1)
    const view = await getSessionView(r.gift, U1, sid), receipt = view.order.receipt!
    expect(receipt.orderNumber).toMatch(/^LIT-[0-9A-F]{8}$/)
    expect(receipt.items.map(i => [i.name, i.copies])).toEqual([['Fine Art Print', 1], ['Gallery Canvas', 2]])
    expect(receipt.items[0].effect).not.toBe('')
    expect(receipt.subtotalCents + receipt.shippingCents + receipt.taxCents).toBe(receipt.totalCents)
    expect(receipt.stage).toBe('not_submitted'); expect(receipt.fulfilmentReference).toBeNull()
    expect(receipt.confirmationEmail).toBe('not_sent')                 // nothing is claimed without the email service's record
    expect((await getSessionView({ ...r.gift, confirmationStatus: async () => 'sent' }, U1, sid)).order.receipt!.confirmationEmail).toBe('sent')
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe(BODY.email)
    for (const part of [receipt.orderNumber, 'Not yet submitted to our print partner', 'Fine Art Print', 'Total paid', '1 Main St', 'Budget', 'Not yet available', 'Concierge', 'Physical order support']) expect(sent[0].text).toContain(part)
    expect(sent[0].html.match(/<img /g)).toHaveLength(2)
  })
  it('a mail failure never fails payment confirmation', async () => {
    const r = rig(); vi.stubGlobal('fetch', r.fetchMock)
    const { sid } = await cart(r)
    const out = await checkout(r, sid); r.pay(out.stripeSessionId)
    const done = await confirmGiftOrder({ stripe: r.stripe, store: r.store, notify: (s, u) => sendGiftConfirmation({ store: r.store, storage: r.gift.storage, send: async () => { throw new Error('print_email_unconfigured') } }, s, u) }, out.stripeSessionId, U1)
    expect(done.confirmed).toBe(true)
  })
})
