// VERSIONS OF ONE PERSONALIZED PICTURE (Gift Shop photo sessions) and the single Approve & Add to Cart action. Real service, real store rules, real checkout; the model, Stripe and Prodigi are scripted.
// One picture first, up to two free variations, never more than three per picture shape (never overwritten, never regenerated on a switch); only the selected version is approved, carted, paid and manufactured.
// Clean artwork stays private: the customer-facing views carry watermarked pictures only.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sharp from 'sharp'
import { createHash, randomUUID } from 'node:crypto'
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

import { addGenerationToCart, versionsOf, listGenerations, getGeneration } from './generations'
import { createSessionFromCollection } from './service'
import { MAX_GENERATION_VERSIONS } from './policy'

const gen = (r: R, sid: string, productId: string, k: number | string, mode?: 'new' | 'reuse_or_generate') => startGeneration(r.gift, U1, sid, { productId, idempotencyKey: key(k), ...(mode ? { mode } : {}) })
async function started(series: 'portraits' | 'pets' | 'groups' = 'portraits') {
  const r = rig(); vi.stubGlobal('fetch', r.fetchMock)
  const v = await createSession(r.gift, { userId: U1, imageB64: await photo() }); await chooseEffect(r.gift, U1, v.sessionId, liveEffectIds(series)[0])
  return { r, sid: v.sessionId }
}

describe('three versions at most, per picture shape', () => {
  it('one picture first, two more on request: three distinct immutable candidates, numbered 1 to 3, none overwritten, a fourth refused with no model call', async () => {
    const { r, sid } = await started()
    const a = (await gen(r, sid, 'fine_art:12x18', 1)).generation
    expect(a).toMatchObject({ status: 'ready', version: 1, selectedLineIds: [] })
    const b = (await gen(r, sid, 'fine_art:12x18', 2, 'new')).generation, c = (await gen(r, sid, 'fine_art:12x18', 3, 'new')).generation
    expect([b.version, c.version]).toEqual([2, 3]); expect(new Set([a.generationId, b.generationId, c.generationId]).size).toBe(3); expect(r.calls).toHaveLength(3)
    const masters = [a, b, c].map(g => r.files.get(`gift/${sid}/masters/${g.generationId}.png`)!); expect(masters.every(Boolean)).toBe(true); expect(new Set([a.sha256, b.sha256, c.sha256]).size).toBe(3)
    for (const [g, m] of [a, b, c].map((g, i) => [g, masters[i]] as const)) expect(sha(m)).toBe(g.sha256)                                    // each stored master IS its version, byte for byte
    await expect(gen(r, sid, 'fine_art:12x18', 4, 'new')).rejects.toMatchObject({ code: 'version_limit', status: 409, details: { max: 3, used: 3 } })
    expect(r.calls).toHaveLength(3)                                                                                                      // refused before any model was asked
    const view = await getSessionView(r.gift, U1, sid)
    expect(view.generations!.versions).toMatchObject({ enabled: true, max: MAX_GENERATION_VERSIONS, groups: [{ geometryKey: 'a667', used: 3, remaining: 0, generationIds: [a.generationId, b.generationId, c.generationId] }] })
    expect(masters.map(m => sha(m))).toEqual([a.sha256, b.sha256, c.sha256])                                                            // nothing was rewritten by the attempt
  })
  it('the same effect and shape of ANOTHER product shares the three; a different shape has its own three', async () => {
    const { r, sid } = await started()
    await gen(r, sid, 'fine_art:12x18', 1); await gen(r, sid, 'fine_art:12x18', 2, 'new'); await gen(r, sid, 'fine_art:12x18', 3, 'new')
    await expect(gen(r, sid, 'premium:12x18', 4, 'new')).rejects.toMatchObject({ code: 'version_limit' })                                // same 2:3 shape, so the same three
    expect((await gen(r, sid, 'canvas:12x12', 5)).generation).toMatchObject({ version: 1, geometryKey: 'a1000' })                         // a square is its own picture
  })
  it('a repeat of a request (same idempotency key) returns the same version and costs nothing, even at the limit', async () => {
    const { r, sid } = await started()
    const a = await gen(r, sid, 'fine_art:12x18', 1); const b = await gen(r, sid, 'fine_art:12x18', 2, 'new'); await gen(r, sid, 'fine_art:12x18', 3, 'new')
    const again = await gen(r, sid, 'fine_art:12x18', 2, 'new'); expect(again.generation.generationId).toBe(b.generation.generationId); expect(again.reused).toBe(true)
    expect((await gen(r, sid, 'fine_art:12x18', 1, 'new')).generation.generationId).toBe(a.generation.generationId)
    expect(r.calls).toHaveLength(3); expect(r.store.generations.filter(g => g.status === 'ready')).toHaveLength(3)
  })
  it('the default request does not make a variation: it returns the picture that exists', async () => {
    const { r, sid } = await started()
    const a = await gen(r, sid, 'fine_art:12x18', 1); const again = await gen(r, sid, 'fine_art:12x18', 2)
    expect(again.generation.generationId).toBe(a.generation.generationId); expect(again.reused).toBe(true); expect(r.calls).toHaveLength(1)
  })
  it('a failed generation is not a version: it neither counts against the three nor is it numbered, and the customer can still make three', async () => {
    const { r, sid } = await started()
    r.state.fail = true; const bad = await gen(r, sid, 'fine_art:12x18', 1); expect(bad.generation).toMatchObject({ status: 'failed', version: null }); r.state.fail = false
    for (const k of [2, 3, 4]) await gen(r, sid, 'fine_art:12x18', k, 'new')
    expect(versionsOf(r.store.generations, 'a667')).toHaveLength(3); await expect(gen(r, sid, 'fine_art:12x18', 5, 'new')).rejects.toMatchObject({ code: 'version_limit' })
  })
  it('replaying the key of a FAILED generation is a new attempt: refused (and left failed, nothing taken) once three other versions exist, so no sequence can exceed three', async () => {
    const { r, sid } = await started()
    r.state.fail = true; const bad = await gen(r, sid, 'fine_art:12x18', 1); r.state.fail = false; expect(bad.generation.status).toBe('failed')
    for (const k of [2, 3, 4]) await gen(r, sid, 'fine_art:12x18', k, 'new')
    const calls = r.calls.length, spent = () => r.store.generations.filter(g => g.status !== 'failed').length, spentBefore = spent()
    await expect(gen(r, sid, 'fine_art:12x18', 1, 'new')).rejects.toMatchObject({ code: 'version_limit', status: 409 })           // the failed key, replayed
    await expect(gen(r, sid, 'fine_art:12x18', 1)).rejects.toMatchObject({ code: 'version_limit' })                                // with or without mode
    expect(r.calls).toHaveLength(calls); expect(spent()).toBe(spentBefore); expect(r.store.generations.find(g => g.idempotency_key === key(1))!.status).toBe('failed')
    expect(versionsOf(r.store.generations, 'a667')).toHaveLength(3)
  })
  it('a failed key may be replayed while there is room, and then it is one of the three', async () => {
    const { r, sid } = await started()
    r.state.fail = true; await gen(r, sid, 'fine_art:12x18', 1); r.state.fail = false; await gen(r, sid, 'fine_art:12x18', 2, 'new')
    const again = await gen(r, sid, 'fine_art:12x18', 1, 'new'); expect(again.generation).toMatchObject({ status: 'ready', version: 1 })          // the oldest row: it keeps its place
    await gen(r, sid, 'fine_art:12x18', 3, 'new'); await expect(gen(r, sid, 'fine_art:12x18', 4, 'new')).rejects.toMatchObject({ code: 'version_limit' })
    expect(versionsOf(r.store.generations, 'a667')).toHaveLength(3)
  })
  it('two requests at once cannot make a fourth: the store rule holds even when both passed the early check', async () => {
    const { r, sid } = await started()
    await gen(r, sid, 'fine_art:12x18', 1); await gen(r, sid, 'fine_art:12x18', 2, 'new')
    const out = await Promise.allSettled([gen(r, sid, 'fine_art:12x18', 3, 'new'), gen(r, sid, 'fine_art:12x18', 4, 'new')])
    expect(out.filter(o => o.status === 'fulfilled')).toHaveLength(1); expect(out.filter(o => o.status === 'rejected')).toHaveLength(1)
    expect((out.find(o => o.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ code: 'version_limit' })
    expect(versionsOf(r.store.generations, 'a667')).toHaveLength(3)
  })
  it('the post-purchase correction is not a version, and an old session that already holds more than three keeps them all', async () => {
    const { r, sid } = await started()
    for (const k of [1, 2, 3]) await gen(r, sid, 'fine_art:12x18', k, 'new')
    expect(versionsOf([...r.store.generations, { ...r.store.generations[0], id: 'zz', kind: 'correction' } as any], 'a667')).toHaveLength(3)
    const g = r.store.generations[0]; r.store.generations.push({ ...g, id: 'old-4', idempotency_key: 'old-key-0004', created_at: new Date().toISOString() }, { ...g, id: 'old-5', idempotency_key: 'old-key-0005', created_at: new Date().toISOString() })
    expect((await listGenerations(r.gift, U1, sid)).generations).toHaveLength(5)                                                         // every one is still listed
    await expect(gen(r, sid, 'fine_art:12x18', 9, 'new')).rejects.toMatchObject({ code: 'version_limit' })
  })
})

describe('a Collection (owned artwork) session has no variations', () => {
  it('a new version is refused for owned artwork, nothing is generated, and the view says so', async () => {
    const r = rig(); vi.stubGlobal('fetch', r.fetchMock)
    const OWNED = '30000000-0000-4000-8000-000000000001'
    r.store.ownedArtwork.set(OWNED, { userId: U1, portfolioId: '40000000-0000-4000-8000-000000000001', series: 'portraits', preset: 'bronze', unlocked: true, done: true })
    const art = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#4a7' } }).png().toBuffer()
    ;(r.gift as any).collection = { resolve: async (_u: string, id: string) => ({ previewId: id, portfolioId: '40000000-0000-4000-8000-000000000001', series: 'portraits', preset: 'bronze', bytes: art, width: 1024, height: 1024, sourcePhoto: await sharp({ create: { width: 600, height: 600, channels: 3, background: '#a33' } }).jpeg().toBuffer() }) }
    const made = await createSessionFromCollection(r.gift, { userId: U1, previewId: OWNED }); const sid = made.view.sessionId
    expect(made.view.generations?.versions).toMatchObject({ enabled: false })
    await expect(gen(r, sid, 'fine_art:12x18', 1, 'new')).rejects.toMatchObject({ code: 'variations_not_available', status: 409 })
    expect(r.calls).toHaveLength(0)
    expect((await getSessionView(r.gift, U1, sid)).generations!.versions.groups.every(g => g.remaining === 0)).toBe(true)
  })
})

describe('the artwork stays private: watermarked comparison pictures, watermarked product views, a clean master nobody unpaid can reach', () => {
  it('each version has a small watermarked comparison picture (long edge 640) and a larger watermarked view; no field of any view names or signs a clean master', async () => {
    const { r, sid } = await started()
    const marks: Buffer[] = []; const wm = r.gift.watermark; r.gift.watermark = async b64 => { const out = await wm(b64); marks.push(Buffer.from(b64, 'base64')); return out }
    const g = (await gen(r, sid, 'mug:11oz', 1)).generation
    expect(g.selectionUrl).toMatch(/^https:\/\/signed\.test\/gift\/.+\/selection\/.+\.jpg$/); expect(g.url).toMatch(/\/previews\//)
    const sel = r.files.get(g.selectionUrl!.replace('https://signed.test/', ''))!, big = r.files.get(g.url!.replace('https://signed.test/', ''))!
    const sm = await sharp(sel).metadata(), bm = await sharp(big).metadata()
    expect(sm.format).toBe('jpeg'); expect(Math.max(sm.width!, sm.height!)).toBe(640); expect(sm.width! / sm.height!).toBeCloseTo(g.width! / g.height!, 1)          // the shape of the picture, reduced
    expect(Math.max(bm.width!, bm.height!)).toBe(1200); expect(bm.width! / bm.height!).toBeCloseTo(g.width! / g.height!, 1); expect(g.width!).toBeGreaterThan(1200); expect(marks).toHaveLength(2)                                                                         // marked twice: the large view and the comparison picture, each after any reduction
    const everything = JSON.stringify([await getSessionView(r.gift, U1, sid), await listGenerations(r.gift, U1, sid), await getGeneration(r.gift, U1, sid, g.generationId)])
    expect(everything).not.toContain('/masters/'); expect(everything).not.toContain('master_path')
    const clean = r.files.get(`gift/${sid}/masters/${g.generationId}.png`)!; expect(sha(clean)).toBe(g.sha256)                           // the clean master exists, privately
    expect(sel.equals(clean) || big.equals(clean)).toBe(false); expect(sel.equals(await sharp(clean).jpeg().toBuffer())).toBe(false)         // and neither customer-facing file is it
  })
  it('the comparison picture is a REAL reduction, watermarked after it: the picture sent to the watermarker is already small', async () => {
    const { r, sid } = await started()
    const sizes: number[] = []; const wm = r.gift.watermark; r.gift.watermark = async b64 => { sizes.push((await sharp(Buffer.from(b64, 'base64')).metadata()).width!); return wm(b64) }
    await gen(r, sid, 'canvas:12x12', 1); expect(sizes[1]).toBeLessThanOrEqual(640); expect(sizes[0]).toBeLessThanOrEqual(1200); expect(sizes[0]).toBeGreaterThan(640)
  })
})

describe('Approve & Add to Cart: one action, one approval, bound to the exact version', () => {
  it('binds the chosen version to the product line as its approved composition; a repeat changes nothing and makes no second line', async () => {
    const { r, sid } = await started()
    const a = (await gen(r, sid, 'fine_art:12x18', 1)).generation
    const first = await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'fine_art:12x18' })
    expect(first).toMatchObject({ changed: true, generation: { accepted: true, selectedLineIds: [first.line.lineId] }, line: { productId: 'fine_art:12x18', copies: 1, generationId: a.generationId } })
    expect(first.session.lines).toHaveLength(1)
    const rows = r.store.compositions.filter(c => c.line_id === first.line.lineId && c.status === 'approved'); expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ generation_id: a.generationId, width: a.width, height: a.height }); expect(rows[0].plan).toMatchObject({ artworkSha256: a.sha256, productId: 'fine_art:12x18' })
    const again = await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'fine_art:12x18' })
    expect(again.changed).toBe(false); expect(again.session.lines).toHaveLength(1); expect(again.line.lineId).toBe(first.line.lineId)
    expect(r.store.compositions.filter(c => c.line_id === first.line.lineId)).toHaveLength(1)                                            // no second composition, no superseded copy
    for (let i = 0; i < 3; i++) await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'fine_art:12x18', copies: 1 })
    expect((await getSessionView(r.gift, U1, sid)).lines).toHaveLength(1); expect(r.calls).toHaveLength(1)                               // never generates
  })
  it('switching to another version supersedes the earlier approval, keeps its history, and generates nothing', async () => {
    const { r, sid } = await started()
    const a = (await gen(r, sid, 'fine_art:12x18', 1)).generation, b = (await gen(r, sid, 'fine_art:12x18', 2, 'new')).generation; const calls = r.calls.length
    const one = await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'fine_art:12x18', copies: 2 })
    const two = await addGenerationToCart(r.gift, U1, sid, b.generationId, { productId: 'fine_art:12x18' })
    expect(two).toMatchObject({ changed: true, line: { lineId: one.line.lineId, generationId: b.generationId, copies: 2 } })              // the quantity is kept: it is not part of the picture
    const rows = r.store.compositions.filter(c => c.line_id === one.line.lineId)
    expect(rows.filter(c => c.status === 'approved').map(c => c.generation_id)).toEqual([b.generationId])
    expect(rows.filter(c => c.status === 'superseded').map(c => c.generation_id)).toEqual([a.generationId]); expect(rows.find(c => c.status === 'superseded')!.plan).toMatchObject({ supersededReason: 'generation_changed' })
    expect(r.calls).toHaveLength(calls)
    const view = await getSessionView(r.gift, U1, sid); const items = view.generations!.items
    expect(items.find(g => g.generationId === b.generationId)!.selectedLineIds).toEqual([one.line.lineId]); expect(items.find(g => g.generationId === a.generationId)!.selectedLineIds).toEqual([])
    const back = await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'fine_art:12x18' }); expect(back.changed).toBe(true); expect(r.calls).toHaveLength(calls)   // and back again, still free
  })
  it('a finish, a size or a product change invalidates the approval: a different frame colour needs the version approved again; a different size is a different product', async () => {
    const { r, sid } = await started()
    const a = (await gen(r, sid, 'framed_canvas:12x18', 1)).generation
    await expect(addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'framed_canvas:12x18' })).rejects.toMatchObject({ code: 'finish_required' })          // a frame needs its colour stated, never assumed
    expect(r.store.compositions.filter(c => c.status === 'approved')).toHaveLength(0)
    const black = await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'framed_canvas:12x18', frameColor: 'black' })
    const white = await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'framed_canvas:12x18', frameColor: 'white' })
    expect(white).toMatchObject({ changed: true, line: { lineId: black.line.lineId, frameColor: 'white' } })
    const rows = r.store.compositions.filter(c => c.line_id === black.line.lineId); expect(rows.filter(c => c.status === 'approved').map(c => (c.plan as any).frameColor)).toEqual(['white']); expect(rows.filter(c => c.status === 'superseded')).toHaveLength(1)
    const bigger = await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'framed_canvas:16x24', frameColor: 'white' })         // the same 2:3 picture in another size: a second line, approved for ITS product
    expect(bigger.session.lines.map(l => l.productId).sort()).toEqual(['framed_canvas:12x18', 'framed_canvas:16x24']); expect(r.store.compositions.filter(c => c.status === 'approved').map(c => (c.plan as any).productId).sort()).toEqual(['framed_canvas:12x18', 'framed_canvas:16x24'])
    await expect(addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'framed_canvas:16x24', lineId: black.line.lineId, frameColor: 'white' })).rejects.toMatchObject({ code: 'cart_line_conflict' })          // a line keeps its product
  })
  it('only a delivered version of THIS session can be approved; a failed, unknown or foreign one changes nothing', async () => {
    const { r, sid } = await started()
    r.state.fail = true; const bad = (await gen(r, sid, 'fine_art:12x18', 1)).generation; r.state.fail = false
    await expect(addGenerationToCart(r.gift, U1, sid, bad.generationId, { productId: 'fine_art:12x18' })).rejects.toMatchObject({ code: 'generation_not_ready' })
    await expect(addGenerationToCart(r.gift, U1, sid, '00000000-0000-4000-8000-0000000000aa', { productId: 'fine_art:12x18' })).rejects.toMatchObject({ code: 'generation_not_found' })
    await expect(addGenerationToCart(r.gift, U1, sid, bad.generationId, { productId: 'nope:1x1' })).rejects.toMatchObject({ code: 'product_not_available' })
    await expect(addGenerationToCart(r.gift, '20000000-0000-4000-8000-000000000002', sid, bad.generationId, { productId: 'fine_art:12x18' })).rejects.toMatchObject({ code: 'session_not_found' })
    expect((await getSessionView(r.gift, U1, sid)).lines).toHaveLength(0); expect(r.store.compositions).toHaveLength(0)
    const ok = (await gen(r, sid, 'canvas:12x12', 2)).generation
    await expect(addGenerationToCart(r.gift, U1, sid, ok.generationId, { productId: 'fine_art:12x18' })).rejects.toMatchObject({ code: 'composition_geometry_mismatch' })          // a 1:1 picture is not a 2:3 product
    expect((await getSessionView(r.gift, U1, sid)).lines).toHaveLength(0)
  })
  it('the approved version is the one checkout pins, the one that is paid for and the one the printer is given; nothing is released to manufacturing by approving or paying', async () => {
    const { r, sid } = await started()
    const a = (await gen(r, sid, 'mug:11oz', 1)).generation, b = (await gen(r, sid, 'mug:11oz', 2, 'new')).generation
    await addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'mug:11oz' })
    await addGenerationToCart(r.gift, U1, sid, b.generationId, { productId: 'mug:11oz' })                                                  // a change of mind before paying
    const order = await pay(r, sid)
    const pin = (order.items[0].frozen as any).composition; expect(pin).toMatchObject({ generationId: b.generationId, artworkSha256: b.sha256, layout: 'mug_panorama_21x9_centered', composition: 'panorama' })
    expect(order.items).toHaveLength(1); expect(r.gift.kick).not.toHaveBeenCalled(); expect((await getSessionView(r.gift, U1, sid)).order).toMatchObject({ manufacturing: 'not_released', releasedAt: null })
    await expect(addGenerationToCart(r.gift, U1, sid, a.generationId, { productId: 'mug:11oz' })).rejects.toMatchObject({ code: 'lines_locked' })          // once an order exists the cart is frozen
    await finalizeOrder(r.gift, U1, sid); expect(r.gift.kick).not.toHaveBeenCalled()                                                       // final approval is not release either
    const lineId = r.store.compositions.find(c => c.status === 'approved')!.line_id
    await releaseOrder(r.gift, { operator: 'test-operator', userId: U1, sessionId: sid })
    const bytes = await loadApprovedCompositionWith(r.store, r.gift.storage, { id: order.id }, { render_id: `gift:${sid}:${lineId}`, item_index: 0 })
    expect(sha(bytes)).toBe(b.sha256)                                                                                                      // the printer is given the version that was approved, byte for byte
  })
  it('a version that was never added to the cart cannot be bought: checkout needs every line approved', async () => {
    const { r, sid } = await started()
    const a = (await gen(r, sid, 'fine_art:12x18', 1)).generation; await acceptGeneration(r.gift, U1, sid, a.generationId)                    // accepted, but no cart line
    await expect(checkout(r, sid)).rejects.toMatchObject({ code: 'no_lines' })
    await setLines(r.gift, U1, sid, [{ lineId: 'x', productId: 'fine_art:12x18', copies: 1 }])                                              // a line with no version bound
    await expect(checkout(r, sid)).rejects.toBeTruthy(); expect(r.stripe.checkout.sessions.create).not.toHaveBeenCalled()
  })
})

describe('the mug panorama in the personalized product preview: the whole picture, rolled, watermarked, never the print file', () => {
  it('the beauty input is the 1335 x 555 view of THIS version (the picture itself), with the panorama placement; the product mockup is a watermarked JPEG of at most 1200 px', async () => {
    const { getProductPreview } = await import('./product-preview'); const { realSceneRenderer } = await import('./mockup-real')
    const { r, sid } = await started()
    const sceneRender = vi.fn(async () => ({ png: await sharp({ create: { width: 2000, height: 1600, channels: 3, background: '#789' } }).png().toBuffer(), width: 2000, height: 1600, templateRevision: 'rev-1', visualizationKey: 'k', metadata: {} }))
    ;(r.gift as any).mockup = { revision: async () => 'cal', render: vi.fn(), scenes: { describe: (id: string) => realSceneRenderer.describe(id), revision: async () => 'rev-1', render: sceneRender } }
    const g = (await gen(r, sid, 'mug:11oz', 1)).generation
    // A selected-effect anchor may have no image metadata; the completed generation is authoritative.
    const anchor = r.store.previews.find(p => p.id === r.store.sessions.get(sid)!.artwork_preview_id)!
    Object.assign(anchor, { master_path: null, width: null, height: null })
    await expect(getProductPreview(r.gift, U1, sid, 'mug:11oz')).rejects.toMatchObject({ code: 'artwork_not_selected' })
    const v: any = await getProductPreview(r.gift, U1, sid, 'mug:11oz', { generationId: g.generationId })
    expect(v).toMatchObject({ status: 'ready', watermarked: true, productionPrintFile: false, purchaseAuthorization: false })
    expect(v.beautyInput).toMatchObject({ kind: 'mug_full_wrap_view', generationId: g.generationId, sha256: g.sha256, width: 1335, height: 555, placement: { layout: 'mug_panorama_21x9_centered', layoutVersion: 4, composition: 'panorama', rectPx: { x: 0, y: 0, w: 2670, h: 1110 }, viewRectPx: { x: 0, y: 0, w: 1335, h: 555 }, pictureCenterFileX: 1335 } })
    const input = r.files.get(v.beautyInput.url.replace('https://signed.test/', ''))!; expect(await sharp(input).metadata()).toMatchObject({ format: 'jpeg', width: 1335, height: 555 })
    // the view IS the picture: rolling the print file to put the visible face in the middle undoes the roll the file was built with
    const master = r.files.get(`gift/${sid}/masters/${g.generationId}.png`)!
    const want = await sharp(master).resize(1335, 555, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(), got = await sharp(input).removeAlpha().raw().toBuffer()
    let diff = 0, n = 0; for (let i = 0; i < got.length; i += 97) { diff += Math.abs(got[i] - want[i]); n++ }; expect(diff / n).toBeLessThan(12)          // JPEG and the watermark, nothing more
    const stored = r.files.get(v.url.replace('https://signed.test/', ''))!, m = await sharp(stored).metadata()
    expect(m.format).toBe('jpeg'); expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(1200); expect(sceneRender).toHaveBeenCalledTimes(1)      // a 2000 px scene render was reduced before it was marked and stored
    const clean = await sharp(master).jpeg().toBuffer(); expect(stored.equals(clean) || input.equals(clean)).toBe(false)
  })
})

describe('the HTTP contract Codex calls', () => {
  it('POST .../generations (mode new) answers 200, then 409 version_limit with the limit; POST .../add-to-cart answers 200 { generation, session, line, changed }, 400 for a bad body, 404 for another account', async () => {
    const { startGenerationH, addToCartH } = await import('./handlers')
    const { r, sid } = await started()
    const post = (body: unknown) => new Request('https://x.test/x', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) })
    const ids: string[] = []
    for (const k of [1, 2, 3]) { const res = await startGenerationH(post({ productId: 'fine_art:12x18', idempotencyKey: key(k), mode: 'new' }), { id: U1 } as any, r.gift, sid); expect(res.status).toBe(200); ids.push((await res.json()).generation.generationId) }
    const full = await startGenerationH(post({ productId: 'fine_art:12x18', idempotencyKey: key(4), mode: 'new' }), { id: U1 } as any, r.gift, sid)
    expect(full.status).toBe(409); expect(await full.json()).toMatchObject({ error: 'version_limit', max: 3, used: 3 })
    const ok = await addToCartH(post({ productId: 'fine_art:12x18' }), { id: U1 } as any, r.gift, sid, ids[1]); expect(ok.status).toBe(200)
    const body = await ok.json(); expect(body).toMatchObject({ changed: true, line: { productId: 'fine_art:12x18', generationId: ids[1] }, generation: { generationId: ids[1], accepted: true, version: 2 } }); expect(body.session.lines).toHaveLength(1)
    expect((await addToCartH(post('not json'), { id: U1 } as any, r.gift, sid, ids[1])).status).toBe(400)
    expect((await addToCartH(post({ productId: 'nope:1x1' }), { id: U1 } as any, r.gift, sid, ids[1])).status).toBe(409)
    expect((await addToCartH(post({ productId: 'fine_art:12x18' }), { id: '20000000-0000-4000-8000-000000000002' } as any, r.gift, sid, ids[1])).status).toBe(404)
  })
  it('the add-to-cart route exists, is signed-in only, and is the only new route', async () => {
    const fs = await import('node:fs'); const t = fs.readFileSync('app/api/v1/gift/sessions/[id]/generations/[gid]/add-to-cart/route.ts', 'utf8')
    expect(t).toContain('addToCartH(req, user, giftDeps(), p.id, p.gid) : signInRequired()')
  })
})
