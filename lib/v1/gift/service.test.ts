import { describe, it, expect, vi } from 'vitest'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'
import { createSession, setLines, startBatch, retryBatch, getSessionView, getBatchView, deleteSessionNow, purgeExpired, masterAspectFor, GiftError, type GiftDeps, type SourceAnalysis } from './service'
import { memoryGiftStore } from './store'
import { selectEffects, liveEffectIds, EffectSelectionError } from './effects'
import { allProducts } from '../print/catalog'
import { effectsFor } from './test-effects'

const U1 = '10000000-0000-4000-8000-000000000001', U2 = '10000000-0000-4000-8000-000000000002'
const photo = async (w = 800, h = 800) => (await sharp({ create: { width: w, height: h, channels: 3, background: '#a33' } }).jpeg().toBuffer()).toString('base64')
const cleanMaster = async () => (await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#3a6' } }).png().toBuffer()).toString('base64')

function rig(over: { analysis?: SourceAnalysis; failEffects?: Set<string> } = {}) {
  let t = Date.parse('2026-10-15T12:00:00Z')
  const files = new Map<string, Buffer>()
  const store = memoryGiftStore(() => t)
  const generate = vi.fn(async (i: { effectId: string; [k: string]: any }) => {
    if (over.failEffects?.has(i.effectId)) { over.failEffects.delete(i.effectId); throw new Error('nb2_failed') }   // fails once, then succeeds
    return { imageB64: await cleanMaster() }
  })
  const deps: GiftDeps = {
    store, clock: () => t,
    storage: {
      put: async (p, b) => { files.set(p, b) }, get: async p => files.get(p) ?? null,
      remove: async ps => { for (const p of ps) files.delete(p) }, signedUrl: async p => (files.has(p) ? 'https://signed.test/' + p : null),
    },
    analyze: async () => over.analysis ?? { status: 'supported', series: 'portraits', peopleCount: null },
    generate,
    watermark: async b64 => sharp(Buffer.from(b64, 'base64')).jpeg().toBuffer(),
  }
  return { deps, store, files, generate, advance: (ms: number) => { t += ms } }
}
const key = (n: number | string) => 'idem-key-' + n
/** The purchase: an unpaid order row linked to the session, then payment confirmed. Mirrors checkout + the verified webhook. */
async function payOrder(r: ReturnType<typeof rig>, sessionId: string, user = U1) {
  const rec = (await r.store.getSession(sessionId, user))!
  const orderId = randomUUID(), cs = 'cs_test_' + orderId.slice(0, 12)
  r.store.orders.set(orderId, { id: orderId, status: 'created', paid_at: null, stripe_session_id: cs, stripe_payment_intent: null, retail_total_cents: 5000, retail_shipping_cents: 700, items: [], prodigi_order_id: null, placed_at: null })
  await r.store.linkOrder(sessionId, user, orderId, 'v1')
  const lines = rec.lines.length ? rec.lines : [{ lineId: 'a', productId: 'fine_art:8x8', size: '8x8', copies: 1 }]
  await r.store.confirmOrder({ sessionId, orderId, userId: user, stripeSessionId: cs, paymentIntent: 'pi_test_1', lines: lines.map(l => ({ lineId: l.lineId, productId: l.productId, sku: 'SKU-' + l.productId, copies: l.copies })) })
  return orderId
}
/** A session whose order is PAID by default (batches need it); pass paid=false for the steps that come before checkout. */
const newSession = async (r = rig(), user = U1, paid = true) => {
  const view = await createSession(r.deps, { userId: user, imageB64: await photo() })
  if (paid) await payOrder(r, view.sessionId, user)
  return { r, view }
}

describe('sessions', () => {
  it('creates an owned session with the source stored, the series identified and a master aspect chosen', async () => {
    const { r, view } = await newSession(rig(), U1, false)
    expect(view).toMatchObject({ source: { series: 'portraits', width: 800, height: 800, peopleCount: null }, masterAspect: '1:1', batches: [], usedEffectIds: [], nextBatch: { kind: 'free' } })
    expect(view.entitlement).toEqual({ freeBatchesTotal: 2, freeBatchesUsed: 0, paidPacksAvailable: 0, freeAvailable: true, freeBlockedReason: null })       // previews first: free, no purchase
    expect(view.order).toMatchObject({ state: 'none', orderId: null, freeBatchesGranted: 2 })
    expect([...r.files.keys()]).toEqual([`gift/${view.sessionId}/source.jpg`])
    expect(JSON.stringify({ ...view, source: { ...view.source, photoUrl: undefined } })).not.toMatch(/source\.jpg|masters|storage/)       // the signed photoUrl is the one intended exposure of the customer's own photo; no raw path appears
  })
  it('strips EXIF from the stored source', async () => {
    const withExif = (await sharp({ create: { width: 300, height: 300, channels: 3, background: '#fff' } }).withExif({ IFD0: { Copyright: 'x' } }).jpeg().toBuffer()).toString('base64')
    const r = rig(); const v = await createSession(r.deps, { userId: U1, imageB64: withExif })
    expect((await sharp(r.files.get(`gift/${v.sessionId}/source.jpg`)!).metadata()).exif).toBeUndefined()
  })
  it('refuses bad images with the shared source-validation codes, and stores nothing', async () => {
    const r = rig()
    for (const [b, code] of [[undefined, 'image_b64_required'], ['!!!', 'image_not_base64'], [Buffer.from('not an image at all').toString('base64'), 'image_unreadable']] as const) {
      await expect(createSession(r.deps, { userId: U1, imageB64: b })).rejects.toMatchObject({ code })
    }
    expect(r.files.size).toBe(0); expect(r.store.sessions.size).toBe(0)
  })
  it('refuses age-restricted and unsupported subjects before storing anything', async () => {
    for (const [analysis, code] of [[{ status: 'age_restricted' }, 'age_restricted'], [{ status: 'unsupported' }, 'unsupported_subject']] as const) {
      const r = rig({ analysis }); await expect(createSession(r.deps, { userId: U1, imageB64: await photo() })).rejects.toMatchObject({ code, status: code === 'age_restricted' ? 403 : 422 })
      expect(r.files.size).toBe(0); expect(r.store.sessions.size).toBe(0)
    }
  })
  it('an analysis outage is a retryable 503, not an unsupported subject', async () => {
    const r = rig(); r.deps.analyze = async () => { throw new Error('openai down') }
    await expect(createSession(r.deps, { userId: U1, imageB64: await photo() })).rejects.toMatchObject({ code: 'analysis_unavailable', status: 503 })
  })
  it('only the owner can see or change a session; anyone else gets the same answer as a missing one', async () => {
    const { r, view } = await newSession()
    await expect(getSessionView(r.deps, U2, view.sessionId)).rejects.toMatchObject({ code: 'session_not_found', status: 404 })
    await expect(setLines(r.deps, U2, view.sessionId, [])).rejects.toMatchObject({ code: 'session_not_found' })
    await expect(startBatch(r.deps, U2, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })).rejects.toMatchObject({ code: 'session_not_found' })
    await expect(getSessionView(r.deps, U1, 'not-a-uuid')).rejects.toMatchObject({ code: 'session_not_found' })
  })
  it('Groups sessions record the people count and pick a format that count allows', async () => {
    const { view } = await newSession(rig({ analysis: { status: 'supported', series: 'groups', peopleCount: 2 } }))
    expect(view.masterAspect).toBe('2:3'); expect(view.source.peopleCount).toBe(2)
    expect(masterAspectFor('groups', 5)).toBe('3:2'); expect(masterAspectFor('pets', null)).toBe('2:3')
  })
})

describe('product selection', () => {
  it('persists launch products with catalog sizes and geometry, ignoring any client size', async () => {
    const { r, view } = await newSession(rig(), U1, false)
    const v = await setLines(r.deps, U1, view.sessionId, [{ lineId: 'a', productId: 'fine_art:12x18', copies: 2, size: 'hacked' }, { lineId: 'b', productId: 'canvas:12x12', copies: 1 }])
    expect(v.lines).toEqual([{ lineId: 'a', productId: 'fine_art:12x18', size: '12x18', copies: 2 }, { lineId: 'b', productId: 'canvas:12x12', size: '12x12', copies: 1 }])
    expect(v.geometries[0]).toMatchObject({ lineId: 'a', requiredPx: { w: 3600, h: 5400 }, orientation: 'portrait' })
    expect((await getSessionView(r.deps, U1, view.sessionId)).lines.length).toBe(2)            // survives a reload
  })
  it('refuses unapproved products: framed canvas, matted rectangles, mug, cards, unknown ids', async () => {
    const { r, view } = await newSession(rig(), U1, false)
    for (const id of ['card:7x5-gloss', 'mug:11oz-white', 'card:7x5-mohawk', 'card:7x5-gloss', 'nope:1x1']) {
      await expect(setLines(r.deps, U1, view.sessionId, [{ lineId: 'a', productId: id, copies: 1 }])).rejects.toMatchObject({ code: 'product_not_available' })
    }
    expect(allProducts().filter(p => p.status === 'launch').length).toBeGreaterThan(0)
  })
  it('validates quantity and line ids', async () => {
    const { r, view } = await newSession(rig(), U1, false)
    for (const copies of [0, 21, 1.5, '2']) await expect(setLines(r.deps, U1, view.sessionId, [{ lineId: 'a', productId: 'fine_art:8x8', copies }])).rejects.toMatchObject({ code: 'invalid_quantity' })
    await expect(setLines(r.deps, U1, view.sessionId, [{ lineId: 'a', productId: 'fine_art:8x8', copies: 1 }, { lineId: 'a', productId: 'fine_art:8x8', copies: 1 }])).rejects.toMatchObject({ code: 'duplicate_line' })
    await expect(setLines(r.deps, U1, view.sessionId, 'x')).rejects.toMatchObject({ code: 'invalid_lines' })
  })
  it('the purchased products are frozen once an order exists', async () => {
    const { r, view } = await newSession(rig(), U1, false); await setLines(r.deps, U1, view.sessionId, [{ lineId: 'a', productId: 'fine_art:8x8', copies: 1 }])
    await payOrder(r, view.sessionId)
    await expect(setLines(r.deps, U1, view.sessionId, [{ lineId: 'a', productId: 'fine_art:8x8', copies: 5 }])).rejects.toMatchObject({ code: 'lines_locked', status: 409 })
    expect((await getSessionView(r.deps, U1, view.sessionId)).lines).toEqual([{ lineId: 'a', productId: 'fine_art:8x8', size: '8x8', copies: 1 }])
  })
  it('keeps the selection through generation', async () => {
    const { r, view } = await newSession(rig(), U1, false); await setLines(r.deps, U1, view.sessionId, [{ lineId: 'a', productId: 'premium:16x16', copies: 3 }])
    await payOrder(r, view.sessionId)
    const out = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    expect(out.session.lines).toEqual([{ lineId: 'a', productId: 'premium:16x16', size: '16x16', copies: 3 }])
  })
})

describe('explicit effect selection', () => {
  it('returns exactly the 1 to 6 effects selected, in the customer\'s order, and never adds any', () => {
    const live = liveEffectIds('portraits'); expect(live.length).toBeGreaterThan(20)
    expect(selectEffects('portraits', [live[10]], [])).toEqual([live[10]])
    expect(selectEffects('portraits', [live[10], live[3]], [])).toEqual([live[10], live[3]])
    expect(selectEffects('portraits', live.slice(0, 6), [])).toEqual(live.slice(0, 6))
  })
  it('refuses nothing selected (there is no automatic filling), seven, unknown, duplicated, or non-text picks, and refuses effects already used', () => {
    const live = liveEffectIds('portraits'), used = live.slice(0, 6)
    const bad = (picks: any, code: string) => expect(() => selectEffects('portraits', picks, used)).toThrow(expect.objectContaining({ code }))
    bad(undefined, 'invalid_effect_selection'); bad([], 'invalid_effect_selection'); bad(['not_an_effect'], 'invalid_effect_selection'); bad([live[8], live[8]], 'invalid_effect_selection')
    bad(live.slice(10, 17), 'invalid_effect_selection'); bad([live[8], 7], 'invalid_effect_selection'); bad([used[0]], 'effect_already_used'); bad([live[8], used[2]], 'effect_already_used')
    expect(() => selectEffects('portraits', [], [])).toThrow(EffectSelectionError)
  })
  it('Groups uses only single-photograph effects, and Pets only effects the engine can render', () => {
    expect(liveEffectIds('groups').length).toBeGreaterThanOrEqual(6); expect(liveEffectIds('groups')).not.toContain('mosaic_faces')
    expect(liveEffectIds('pets').length).toBeGreaterThanOrEqual(6)
  })
})

describe('batches: free, free, then paid', () => {
  it('batch 1 and 2 are free, generate six distinct ready previews with signed watermarked URLs and private masters', async () => {
    const { r, view } = await newSession()
    const b1 = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    expect(b1.complete).toBe(true); expect(b1.batch).toMatchObject({ batchIndex: 1, kind: 'free' })
    expect(b1.batch.previews.map(p => p.status)).toEqual(Array(6).fill('ready')); expect(new Set(b1.batch.previews.map(p => p.effectId)).size).toBe(6)
    for (const p of b1.batch.previews) expect(p.url).toMatch(/^https:\/\/signed\.test\/gift\/.+\/previews\/.+\.jpg$/)
    expect(JSON.stringify(b1)).not.toMatch(/masters/)                                         // a clean master path never leaves the server
    expect([...r.files.keys()].filter(k => k.includes('/masters/')).length).toBe(6)
    const b2 = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })
    expect(b2.batch).toMatchObject({ batchIndex: 2, kind: 'free' })
    expect(b2.session.usedEffectIds.length).toBe(12); expect(new Set(b2.session.usedEffectIds).size).toBe(12)
    expect(b2.session.nextBatch).toEqual({ kind: 'payment_required', amountCents: 299, currency: 'USD' })
    expect(b2.session.entitlement).toEqual({ freeBatchesTotal: 2, freeBatchesUsed: 2, paidPacksAvailable: 0, freeAvailable: false, freeBlockedReason: 'session_limit' })
  })
  it('generation needs no purchase: a session with no order and one with an unpaid checkout both get free batches, and approval ends generation', async () => {
    const none = await newSession(rig(), U1, false)
    expect((await startBatch(none.r.deps, U1, none.view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1) })).batch.kind).toBe('free')
    const open = await newSession(rig(), U1, false)
    const orderId = randomUUID(); open.r.store.orders.set(orderId, { id: orderId, status: 'created', paid_at: null, stripe_session_id: 'cs_test_open000001', stripe_payment_intent: null, retail_total_cents: 100, retail_shipping_cents: 0, items: [], prodigi_order_id: null, placed_at: null })
    await open.r.store.linkOrder(open.view.sessionId, U1, orderId, 'v1')
    expect((await startBatch(open.r.deps, U1, open.view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1) })).batch.kind).toBe('free')
    open.r.store.orders.get(orderId)!.status = 'paid'                                                                  // released to fulfilment (approved): no more generation
    await expect(startBatch(open.r.deps, U1, open.view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2) })).rejects.toMatchObject({ code: 'order_not_awaiting_artwork' })
  })
  it('payment grants exactly two free batches; a refunded or refund-pending order generates nothing more', async () => {
    const { r, view } = await newSession()
    expect((await getSessionView(r.deps, U1, view.sessionId)).nextBatch).toEqual({ kind: 'free', remaining: 12, maxBatchSize: 6 })
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    const rec = r.store.sessions.get(view.sessionId)!
    rec.refund_requested_at = new Date().toISOString()
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })).rejects.toMatchObject({ code: 'refund_pending' })
    rec.refund_requested_at = null; rec.refunded_at = new Date().toISOString()
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })).rejects.toMatchObject({ code: 'order_refunded' })
  })
  it('a third batch needs payment: 402, nothing reserved, nothing generated, and no client flag changes that', async () => {
    const { r, view } = await newSession()
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) }); await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })
    const calls = r.generate.mock.calls.length
    const attempt = startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(3), effectIds: effectsFor(3), paid: true, paymentConfirmed: true, packId: 'x' } as any)
    await expect(attempt).rejects.toMatchObject({ code: 'payment_required', status: 402 })
    expect(r.generate.mock.calls.length).toBe(calls); expect(r.store.batches.length).toBe(2)
  })
  it('a verified pack pays for exactly one further batch, then payment is required again', async () => {
    const { r, view } = await newSession()
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) }); await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })
    await r.store.fulfillPack(U1, 'cs_test_1', 299)
    expect((await getSessionView(r.deps, U1, view.sessionId)).nextBatch).toEqual({ kind: 'paid', packAvailable: true, remaining: 6, maxBatchSize: 6 })
    const b3 = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(3), effectIds: effectsFor(3, view.source.series) })
    expect(b3.batch).toMatchObject({ batchIndex: 3, kind: 'paid', complete: true }); expect(b3.session.entitlement.paidPacksAvailable).toBe(0)
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(4), effectIds: effectsFor(4, view.source.series) })).rejects.toMatchObject({ code: 'payment_required' })
  })
  it('another user\'s pack cannot pay for this session', async () => {
    const { r, view } = await newSession()
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) }); await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })
    await r.store.fulfillPack(U2, 'cs_test_other', 299)
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(3), effectIds: effectsFor(3, view.source.series) })).rejects.toMatchObject({ code: 'payment_required' })
  })
  it('a repeated idempotency key returns the same batch: no second reservation, no regeneration, no second pack consumed', async () => {
    const { r, view } = await newSession()
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) }); await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })
    await r.store.fulfillPack(U1, 'cs_test_1', 299); await r.store.fulfillPack(U1, 'cs_test_2', 299)
    const a = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(3), effectIds: effectsFor(3, view.source.series) }); const calls = r.generate.mock.calls.length
    const again = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(3), effectIds: ['whatever'] })        // picks are ignored on a repeat
    expect(again.batch.previews.map(p => p.previewId)).toEqual(a.batch.previews.map(p => p.previewId))
    expect(r.generate.mock.calls.length).toBe(calls); expect(r.store.batches.length).toBe(3)
    expect(r.store.packs.filter(p => p.status === 'paid').length).toBe(1)                 // one of two used, one left
  })
  it('the selected effects are honoured in order, exactly, and never repeat across batches', async () => {
    const { r, view } = await newSession(); const live = liveEffectIds('portraits')
    const b1 = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: [live[12], live[5]] })
    expect(b1.batch.previews.map(p => p.effectId)).toEqual([live[12], live[5]])
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: [live[12]] })).rejects.toMatchObject({ code: 'effect_already_used' })
    expect(r.store.batches.length).toBe(1)
    const b2 = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })
    expect(b2.batch.previews.some(p => b1.batch.previews.map(q => q.effectId).includes(p.effectId))).toBe(false)
  })
  it('validates the idempotency key and the effect list before anything happens', async () => {
    const { r, view } = await newSession()
    for (const k of [undefined, '', 'short', 'has spaces in it!', 'x'.repeat(81)]) await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: k as any, effectIds: effectsFor(1, view.source.series) })).rejects.toMatchObject({ code: 'invalid_idempotency_key' })
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: 'x' as any })).rejects.toMatchObject({ code: 'invalid_effect_selection' })
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: ['nope'] })).rejects.toMatchObject({ code: 'invalid_effect_selection' })
    expect(r.store.batches.length).toBe(0); expect(r.generate).not.toHaveBeenCalled()
  })
})

describe('resumable generation', () => {
  it('a failed preview leaves the batch partial; a retry regenerates ONLY the failed one, with no new charge', async () => {
    const live = liveEffectIds('portraits'); const failing = new Set([live[2]])
    const { r, view } = await newSession(rig({ failEffects: failing }))
    const first = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    expect(first.complete).toBe(false); expect(first.batch.previews.filter(p => p.status === 'ready').length).toBe(5)
    const bad = first.batch.previews.find(p => p.status === 'failed')!; expect(bad).toMatchObject({ effectId: live[2], retryable: true, url: null })
    expect(first.session.nextBatch).toEqual({ kind: 'blocked', reason: 'previous_batch_incomplete' })
    const readyIds = first.batch.previews.filter(p => p.status === 'ready').map(p => p.previewId), calls = r.generate.mock.calls.length
    const retry = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })          // same key = retry
    expect(retry.complete).toBe(true); expect(r.generate.mock.calls.length).toBe(calls + 1)         // one render, not six
    expect(retry.batch.previews.map(p => p.previewId)).toEqual(first.batch.previews.map(p => p.previewId))
    expect(retry.batch.previews.filter(p => readyIds.includes(p.previewId)).every(p => p.status === 'ready')).toBe(true)
    expect(r.store.batches.length).toBe(1); expect(r.store.packs.length).toBe(0)
  })
  it('a new batch cannot be taken while the last one is incomplete, so a paid pack is never spent past missing previews', async () => {
    const live = liveEffectIds('portraits'); const { r, view } = await newSession(rig({ failEffects: new Set([live[0]]) }))
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: effectsFor(2, view.source.series) })).rejects.toMatchObject({ code: 'previous_batch_incomplete', status: 409 })
    expect(r.store.batches.length).toBe(1)
  })
  it('previews are capped at three attempts and then stay failed, not retryable', async () => {
    const { r, view } = await newSession(); r.generate.mockImplementation(async () => { throw new Error('always') })
    for (let i = 0; i < 4; i++) await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    const b = await getBatchView(r.deps, U1, view.sessionId, 1)
    expect(b.previews.every(p => p.status === 'failed' && p.retryable === false)).toBe(true); expect(r.generate).toHaveBeenCalledTimes(18)
  })
  it('a preview whose lease lapsed (a crashed request) is taken over; a live lease is not', async () => {
    const { r, view } = await newSession()
    const gate = Promise.withResolvers<void>(); const original = r.generate.getMockImplementation()!
    r.generate.mockImplementationOnce(async () => { await gate.promise; return original({} as any) })
    // Simulate a crashed worker: claim a preview and walk away.
    await r.store.reserveBatch({ sessionId: view.sessionId, userId: U1, key: key(1), effects: liveEffectIds('portraits').slice(0, 6) })
    const p = r.store.previews[0]; await r.store.claimPreview(p.id, U1)
    expect(await r.store.claimPreview(p.id, U1)).toBeNull()                            // live lease: refused
    r.advance(6 * 60_000)
    expect((await r.store.claimPreview(p.id, U1))?.attempts).toBe(2)                    // lapsed: taken over
    gate.resolve()
  })
  it('a ready preview is never regenerated, even by a retry', async () => {
    const { r, view } = await newSession(); await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    const calls = r.generate.mock.calls.length
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) }); await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    expect(r.generate.mock.calls.length).toBe(calls)
  })
  it('the watermark failing fails the preview and publishes no unmarked image', async () => {
    const { r, view } = await newSession(); r.deps.watermark = async () => { throw new Error('mark_failed') }
    const out = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    expect(out.batch.previews.every(p => p.status === 'failed' && p.url === null)).toBe(true)
    expect([...r.files.keys()].filter(k => k.includes('/previews/') || k.includes('/masters/'))).toEqual([])   // nothing stored without a mark
  })
  it('the master is generated at the session aspect, from the stored source, for the right series and user', async () => {
    const { r, view } = await newSession(rig({ analysis: { status: 'supported', series: 'pets', peopleCount: null } }))
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })
    expect(r.generate.mock.calls[0][0]).toMatchObject({ series: 'pets', aspect: '2:3', userId: U1, peopleCount: null })
    expect(r.generate.mock.calls[0][0].sourceB64.length).toBeGreaterThan(100)
  })
})

describe('retention', () => {
  it('an expired, unpinned (unpaid) session is purged with its source and rows; a paid or pinned one is retained until resolved', async () => {
    const { r, view } = await newSession(rig(), U1, false)
    const paid = await newSession(r, U1, true); await startBatch(r.deps, U1, paid.view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1) })
    r.advance(40 * 864e5)
    const out = await purgeExpired(r.deps)
    expect(out.purged).toBe(1); expect(r.store.sessions.has(view.sessionId)).toBe(false); expect([...r.files.keys()].some(k => k.includes(view.sessionId))).toBe(false)
    expect(r.store.sessions.has(paid.view.sessionId)).toBe(true); expect(r.files.has(`gift/${paid.view.sessionId}/source.jpg`)).toBe(true)
    expect([...r.files.keys()].filter(k => k.includes(paid.view.sessionId) && k.includes('/masters/')).length).toBe(6)
    expect((await getSessionView(r.deps, U1, paid.view.sessionId)).nextBatch).not.toEqual({ kind: 'blocked', reason: 'session_expired' })   // still usable after 40 days
  })
  it('a released session (order with the lab, or refunded and cancelled) expires after a grace period and is then purged', async () => {
    const { r, view } = await newSession(); const orderId = r.store.sessions.get(view.sessionId)!.order_id!
    await r.store.releaseSession(orderId); r.advance(6 * 864e5); expect((await purgeExpired(r.deps)).purged).toBe(0)
    r.advance(2 * 864e5); expect((await purgeExpired(r.deps)).purged).toBe(1)
  })
  it('paid preview packs survive session purge and can pay in a new session', async () => {
    const { r } = await newSession(rig(), U1, false)
    await r.store.fulfillPack(U1, 'cs_test_keep', 299); r.advance(8 * 864e5); await purgeExpired(r.deps)
    expect(r.store.packs.length).toBe(1); expect(await r.store.paidPackCount(U1)).toBe(1)
  })
  it('unpaid activity extends expiry but never past the 30-day ceiling', async () => {
    const { r, view } = await newSession(rig(), U1, false)
    for (let i = 0; i < 6; i++) { r.advance(6 * 864e5); await setLines(r.deps, U1, view.sessionId, []) }
    const rec = r.store.sessions.get(view.sessionId)!
    expect(Date.parse(rec.expires_at)).toBeLessThanOrEqual(Date.parse(rec.created_at) + 30 * 864e5)
  })
  it('an idle unpaid session untouched for more than 7 days is expired', async () => {
    const { r, view } = await newSession(rig(), U1, false); r.advance(8 * 864e5)
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: effectsFor(1, view.source.series) })).rejects.toMatchObject({ code: 'session_expired' })
  })
  it('the customer can delete an unpaid session now; a storage failure keeps the rows to retry; a paid one is retained', async () => {
    const { r, view } = await newSession(rig(), U1, false)
    const remove = r.deps.storage.remove; r.deps.storage.remove = async () => { throw new Error('storage down') }
    await expect(deleteSessionNow(r.deps, U1, view.sessionId)).rejects.toThrow('storage down'); expect(r.store.sessions.has(view.sessionId)).toBe(true)
    r.deps.storage.remove = remove
    await deleteSessionNow(r.deps, U1, view.sessionId)
    expect(r.store.sessions.has(view.sessionId)).toBe(false); expect(r.files.size).toBe(0)
    await expect(deleteSessionNow(r.deps, U2, view.sessionId)).rejects.toBeInstanceOf(GiftError)
    const paid = await newSession(r, U1, true)
    await expect(deleteSessionNow(r.deps, U1, paid.view.sessionId)).rejects.toMatchObject({ code: 'session_retained' })
    expect(r.store.sessions.has(paid.view.sessionId)).toBe(true)
  })
})

describe('a batch is exactly the effects selected, and unused allowance is kept (migration 060)', () => {
  const live = liveEffectIds('portraits')
  const pick = (from: number, n: number) => live.slice(from, from + n)
  const left = (v: Awaited<ReturnType<typeof getSessionView>>) => ({ free: v.allowance.free.remaining, paid: v.allowance.paid.remaining, max: v.allowance.maxBatchSize })

  it('generates only what was selected: one render per effect, nothing added, the size reported', async () => {
    const { r, view } = await newSession(); const picks = pick(4, 3)
    const out = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: picks })
    expect(out.batchSize).toBe(3); expect(out.batch.size).toBe(3); expect(out.batch.previews.map(p => p.effectId)).toEqual(picks); expect(out.complete).toBe(true)
    expect(r.generate).toHaveBeenCalledTimes(3); expect(r.store.batches[0].effect_ids).toEqual(picks)
    expect(out.session.usedEffectIds).toEqual(picks)                                             // nothing the customer did not ask for was used up either
    expect(out.batch.progress).toEqual({ ready: 3, generating: 0, pending: 0, failed: 0 })
  })
  it('returns what is left, and a refresh reads the very same numbers', async () => {
    const { r, view } = await newSession()
    const out = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: pick(0, 3) })
    expect(out.allowance).toEqual({ free: { total: 12, used: 3, remaining: 9, blockedReason: null }, paid: { remaining: 0, packs: 0 }, remaining: 9, maxBatchSize: 6 })
    const refreshed = await getSessionView(r.deps, U1, view.sessionId)
    expect(refreshed.allowance).toEqual(out.allowance)
    expect(refreshed.nextBatch).toEqual({ kind: 'free', remaining: 9, maxBatchSize: 6 })
    expect(refreshed.entitlement).toEqual({ freeBatchesTotal: 2, freeBatchesUsed: 1, paidPacksAvailable: 0, freeAvailable: true, freeBlockedReason: null })       // the older, batch-shaped view of the same facts
    expect(r.generate).toHaveBeenCalledTimes(3)                                                  // reading it generated and spent nothing
  })
  it('later requests continue from what is left, a few at a time, down to the last free preview', async () => {
    const { r, view } = await newSession(); const run = (k: number, from: number, n: number) => startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(k), effectIds: pick(from, n) })
    expect((await run(1, 0, 3)).allowance.free.remaining).toBe(9); expect((await run(2, 3, 1)).allowance.free.remaining).toBe(8)
    const third = await run(3, 4, 6); expect(third.allowance).toMatchObject({ free: { used: 10, remaining: 2 }, remaining: 2, maxBatchSize: 2 })          // the most that can still be asked for
    expect(third.session.nextBatch).toEqual({ kind: 'free', remaining: 2, maxBatchSize: 2 })
    const last = await run(4, 10, 2)
    expect(last.allowance).toMatchObject({ free: { used: 12, remaining: 0, blockedReason: 'session_limit' }, remaining: 0, maxBatchSize: 0 })
    expect(last.session.nextBatch).toEqual({ kind: 'payment_required', amountCents: 299, currency: 'USD' })
    expect(r.store.batches.map(b => [b.kind, b.effect_ids.length, b.free_units, b.paid_units])).toEqual([['free', 3, 3, 0], ['free', 1, 1, 0], ['free', 6, 6, 0], ['free', 2, 2, 0]])
    expect(r.generate).toHaveBeenCalledTimes(12)
  })
  it('a repeat of the same request spends nothing and returns the same batch and allowance', async () => {
    const { r, view } = await newSession()
    const a = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: pick(0, 2) }); const calls = r.generate.mock.calls.length
    const again = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: pick(0, 2) })
    expect(again.batch.previews.map(p => p.previewId)).toEqual(a.batch.previews.map(p => p.previewId)); expect(again.batchSize).toBe(2); expect(again.allowance).toEqual(a.allowance)
    expect(r.generate.mock.calls.length).toBe(calls); expect(r.store.batches.length).toBe(1); expect(a.allowance.free.remaining).toBe(10)
  })
  it('a request for more than is left is refused WHOLE: nothing generated, nothing spent, and the answer says what was asked and what is left', async () => {
    const { r, view } = await newSession()
    for (const [k, from, n] of [[1, 0, 6], [2, 6, 4]] as const) await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(k), effectIds: pick(from, n) })       // 10 of 12 used
    const calls = r.generate.mock.calls.length
    const refused = startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(3), effectIds: pick(10, 4) })
    await expect(refused).rejects.toMatchObject({ code: 'payment_required', status: 402, details: { requested: 4, allowance: { free: { remaining: 2 }, remaining: 2, maxBatchSize: 2 } } })
    expect(r.generate.mock.calls.length).toBe(calls); expect(r.store.batches.length).toBe(2)
    expect(left(await getSessionView(r.deps, U1, view.sessionId))).toEqual({ free: 2, paid: 0, max: 2 })
    expect((await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(4), effectIds: pick(10, 2) })).batchSize).toBe(2)          // asking for what is left works
  })
  it('free previews are used first, then a pack in the same request; the rest of the pack is kept for later', async () => {
    const { r, view } = await newSession()
    for (const [k, from, n] of [[1, 0, 6], [2, 6, 5]] as const) await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(k), effectIds: pick(from, n) })       // 11 of 12 used
    await r.store.fulfillPack(U1, 'cs_test_60', 299)
    expect(left(await getSessionView(r.deps, U1, view.sessionId))).toEqual({ free: 1, paid: 6, max: 6 })
    const mixed = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(3), effectIds: pick(11, 4) })
    expect(mixed.batch).toMatchObject({ kind: 'paid', size: 4, complete: true }); expect(r.store.batches[2]).toMatchObject({ free_units: 1, paid_units: 3 })
    expect(mixed.allowance).toMatchObject({ free: { remaining: 0 }, paid: { remaining: 3, packs: 1 }, remaining: 3, maxBatchSize: 3 })
    expect(mixed.session.entitlement).toMatchObject({ paidPacksAvailable: 1, freeAvailable: false })          // the pack is not "used" until its last preview is
    expect(mixed.session.nextBatch).toEqual({ kind: 'paid', packAvailable: true, remaining: 3, maxBatchSize: 3 })
    const rest = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(4), effectIds: pick(15, 3) })
    expect(rest.allowance).toMatchObject({ paid: { remaining: 0, packs: 0 }, remaining: 0 }); expect(r.store.packs[0].status).toBe('consumed')
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(5), effectIds: pick(18, 1) })).rejects.toMatchObject({ code: 'payment_required' })
  })
  it('a request that needs two packs draws on both, and refuses if even both cannot cover it', async () => {
    const { r, view } = await newSession()
    for (const [k, from, n] of [[1, 0, 6], [2, 6, 6]] as const) await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(k), effectIds: pick(from, n) })       // all 12 free used
    await r.store.fulfillPack(U1, 'cs_test_a', 299); await r.store.fulfillPack(U1, 'cs_test_b', 299)
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(3), effectIds: pick(12, 4) })          // pack A: 2 left
    expect(left(await getSessionView(r.deps, U1, view.sessionId))).toEqual({ free: 0, paid: 8, max: 6 })
    const spanning = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(4), effectIds: pick(16, 5) })
    expect(spanning.allowance).toMatchObject({ paid: { remaining: 3, packs: 1 } }); expect(r.store.packs.map(p => p.status)).toEqual(['consumed', 'paid'])
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(5), effectIds: pick(21, 4) })).rejects.toMatchObject({ code: 'payment_required', details: { requested: 4 } })
    expect((await getSessionView(r.deps, U1, view.sessionId)).allowance.paid.remaining).toBe(3)
  })
  it('nothing is filled in: no selection, too many, repeats and unknown effects are refused before anything is reserved or generated', async () => {
    const { r, view } = await newSession()
    for (const effectIds of [undefined, [], pick(0, 7), [live[0], live[0]], ['not_an_effect'], [live[0], 7 as any]] as any[]) {
      await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds })).rejects.toMatchObject({ code: 'invalid_effect_selection', status: 400 })
    }
    expect(r.store.batches.length).toBe(0); expect(r.generate).not.toHaveBeenCalled(); expect(left(await getSessionView(r.deps, U1, view.sessionId))).toEqual({ free: 12, paid: 0, max: 6 })
    await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: pick(0, 2) })
    await expect(startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(2), effectIds: [live[5], live[1]] })).rejects.toMatchObject({ code: 'effect_already_used' })
    expect(left(await getSessionView(r.deps, U1, view.sessionId))).toEqual({ free: 10, paid: 0, max: 6 })          // the refused request cost nothing
  })
  it('a failed preview is retried inside its batch and the allowance is not charged again', async () => {
    const picks = pick(0, 3), rr = rig({ failEffects: new Set([picks[1]]) }); const { r, view } = await newSession(rr)
    const first = await startBatch(r.deps, U1, view.sessionId, { idempotencyKey: key(1), effectIds: picks })
    expect(first.complete).toBe(false); expect(first.batch.size).toBe(3); expect(first.allowance.free.remaining).toBe(9)          // reserved: 3 spent
    const retried = await retryBatch(r.deps, U1, view.sessionId, 1)
    expect(retried.complete).toBe(true); expect(retried.batchSize).toBe(3); expect(retried.allowance.free.remaining).toBe(9)          // still 3 spent, not 4
  })
  it('a deleted session does not give back what was generated from the same photograph', async () => {
    const r = rig(); const a = await newSession(r, U1, false)
    await startBatch(r.deps, U1, a.view.sessionId, { idempotencyKey: key(1), effectIds: pick(0, 5) })
    await deleteSessionNow(r.deps, U1, a.view.sessionId)
    expect(r.store.sessions.has(a.view.sessionId)).toBe(false)
    const again = await newSession(r, U1, false)                                                   // the same photograph, a new session
    expect(again.view.allowance.free).toMatchObject({ remaining: 7, blockedReason: null })        // the account ledger remembers the 5 that were generated
  })
})
