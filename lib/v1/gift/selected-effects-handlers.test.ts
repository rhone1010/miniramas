// The HTTP face of selected-effects batches (migration 060): what POST /batches, its retry and a refusal answer. The rules themselves are in service.test.ts and migration-060.test.ts.
import { describe, it, expect, vi } from 'vitest'
import sharp from 'sharp'
import { createSession, type GiftDeps } from './service'
import { memoryGiftStore } from './store'
import { startBatchH, retryBatchH } from './handlers'
import { liveEffectIds } from './effects'

const U1 = '10000000-0000-4000-8000-000000000001'
const live = liveEffectIds('portraits')

async function rig() {
  const files = new Map<string, Buffer>(), store = memoryGiftStore()
  const master = (await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#3a6' } }).png().toBuffer()).toString('base64')
  const photo = (await sharp({ create: { width: 800, height: 800, channels: 3, background: '#a33' } }).jpeg().toBuffer()).toString('base64')
  const generate = vi.fn(async () => ({ imageB64: master }))
  const deps: GiftDeps = {
    store, generate, analyze: async () => ({ status: 'supported', series: 'portraits', peopleCount: null }), watermark: async b64 => sharp(Buffer.from(b64, 'base64')).jpeg().toBuffer(),
    storage: { put: async (p, b) => { files.set(p, b) }, get: async p => files.get(p) ?? null, remove: async ps => { for (const p of ps) files.delete(p) }, signedUrl: async p => (files.has(p) ? 'https://signed.test/' + p : null) },
  }
  const view = await createSession(deps, { userId: U1, imageB64: photo })
  const post = async (body: unknown) => { const res = await startBatchH(new Request('https://x.test/api', { method: 'POST', body: JSON.stringify(body) }), { id: U1 }, deps, view.sessionId); return { status: res.status, body: await res.json() } }
  return { deps, store, generate, view, post }
}

describe('POST /api/v1/gift/sessions/{id}/batches', () => {
  it('answers with the batch, how many previews it holds, and what is left', async () => {
    const r = await rig()
    const { status, body } = await r.post({ idempotencyKey: 'http-key-0001', effectIds: live.slice(0, 2) })
    expect(status).toBe(200)
    expect(body).toMatchObject({ status: 'ok', batchSize: 2, batch: { size: 2, complete: true, kind: 'free' }, allowance: { free: { total: 12, used: 2, remaining: 10 }, paid: { remaining: 0, packs: 0 }, remaining: 10, maxBatchSize: 6 } })
    expect(body.batch.previews).toHaveLength(2); expect(body.session.allowance).toEqual(body.allowance); expect(JSON.stringify(body)).not.toMatch(/masters/)
    expect(r.generate).toHaveBeenCalledTimes(2)
  })
  it('refuses a request with no selection (nothing is filled in) with 400, and spends nothing', async () => {
    const r = await rig()
    for (const effectIds of [undefined, [], live.slice(0, 7)]) expect(await r.post({ idempotencyKey: 'http-key-0002', effectIds })).toMatchObject({ status: 400, body: { error: 'invalid_effect_selection' } })
    expect(r.generate).not.toHaveBeenCalled(); expect((await r.post({ idempotencyKey: 'http-key-0003', effectIds: live.slice(0, 1) })).body.allowance.free.remaining).toBe(11)
  })
  it('a request the allowance cannot cover is a 402 that carries the price, what was asked and what is left; nothing is spent', async () => {
    const r = await rig()
    await r.post({ idempotencyKey: 'http-key-0004', effectIds: live.slice(0, 6) }); await r.post({ idempotencyKey: 'http-key-0005', effectIds: live.slice(6, 11) })      // 11 of 12
    const refused = await r.post({ idempotencyKey: 'http-key-0006', effectIds: live.slice(11, 14) })
    expect(refused).toMatchObject({ status: 402, body: { error: 'payment_required', amountCents: 299, currency: 'USD', requested: 3, allowance: { free: { remaining: 1 }, paid: { remaining: 0 }, remaining: 1, maxBatchSize: 1 } } })
    expect(r.store.batches).toHaveLength(2)
    expect((await r.post({ idempotencyKey: 'http-key-0007', effectIds: live.slice(11, 12) })).body).toMatchObject({ status: 'ok', batchSize: 1, allowance: { remaining: 0, maxBatchSize: 0 } })
  })
  it('the retry route reports the same size and allowance, and charges nothing', async () => {
    const r = await rig()
    await r.post({ idempotencyKey: 'http-key-0008', effectIds: live.slice(0, 3) })
    const res = await retryBatchH({ id: U1 }, r.deps, r.view.sessionId, '1'); const body = await res.json()
    expect(res.status).toBe(200); expect(body).toMatchObject({ status: 'ok', batchSize: 3, allowance: { free: { used: 3, remaining: 9 } } }); expect(r.generate).toHaveBeenCalledTimes(3)
  })
})
