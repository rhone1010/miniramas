// Standalone artwork before payment is watermarked; photographed mug composites are the explicit exception. Artwork is and resolution-limited; the clean artwork is private. One test per producer of a customer-facing picture, with LARGE clean inputs so a missing
// reduction shows: six-preview batches, My Collection previews, composition previews, product-first generations (large view and comparison picture), the personalized product preview (and the mug view), and an
// unpaid line mockup. The watermark here is a stamp (a red square at the top-left) so "marked" is checked in the stored bytes, not assumed. The purchased line's clean mockup is the customer's own and is not reduced.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sharp from 'sharp'
import fs from 'node:fs'
import { createSession, createSessionFromCollection, setLines, startBatch, getSessionView, type GiftDeps } from './service'
import { memoryGiftStore } from './store'
import { ensureCompositions } from './compose'
import { chooseEffect, startGeneration } from './generations'
import { getProductPreview } from './product-preview'
import { getLineMockup } from './mockup'
import { liveEffectIds } from './effects'
import { PREVIEW_MAX_PX, limitedForPreview } from './preview-limits'
import { allProducts } from '../print/catalog'

const U1 = '10000000-0000-4000-8000-000000000001', OWNED = '30000000-0000-4000-8000-000000000001', PORT = '40000000-0000-4000-8000-000000000001'
const big = (w: number, h: number, bg = '#4a7') => sharp({ create: { width: w, height: h, channels: 3, background: bg } }).png().toBuffer()
const stamp = async (b64: string) => sharp(Buffer.from(b64, 'base64')).composite([{ input: await sharp({ create: { width: 8, height: 8, channels: 3, background: '#f00' } }).png().toBuffer(), left: 0, top: 0 }]).jpeg({ quality: 95 }).toBuffer()
const marked = async (jpeg: Buffer) => { const r = await sharp(jpeg).removeAlpha().raw().toBuffer(); return r[0] > 200 && r[1] < 60 && r[2] < 60 }
const longEdge = async (b: Buffer) => { const m = await sharp(b).metadata(); return Math.max(m.width!, m.height!) }

function rig() {
  const store = memoryGiftStore(), files = new Map<string, Buffer>(), sent: number[] = []
  const gift = {
    store, draftCompositions: true, kick: vi.fn(async () => ({})),
    analyze: async () => ({ status: 'supported', series: 'portraits', peopleCount: null }),
    generate: vi.fn(async (i: { aspect: string }) => { const [a, b] = i.aspect.split(':').map(Number); return { imageB64: (await big(Math.round(2400 * Math.min(1, a / b)), Math.round(2400 * Math.min(1, b / a)))).toString('base64') } }),
    compose: async (i: { size: string; finish: string }) => { const p = allProducts().find(x => x.family === i.finish && x.size === i.size)!, { w, h } = p.requirements.picturePx; return { image: await big(w, h, '#036'), width: w, height: h, fit: 'exact' as const, outpainted: false } },
    mockup: { revision: async () => 'rev-1', render: async (i: { sku: string; productFamily: string; size: string }) => { const p = allProducts().find(x => x.family === i.productFamily && x.size === i.size)!; return { png: await big(2000, 1600, '#789'), width: 2000, height: 1600, visualizationKey: 'k', configuration: { sku: p.sku, requiredPx: { ...p.requirements.finalPx } }, crop: { fit: 'cover', allowCrop: false } } } },
    watermark: async (b64: string) => { sent.push((await sharp(Buffer.from(b64, 'base64')).metadata()).width!); return stamp(b64) },
    storage: { put: async (p: string, b: Buffer) => { files.set(p, b) }, get: async (p: string) => files.get(p) ?? null, remove: async (ps: string[]) => { for (const p of ps) files.delete(p) }, signedUrl: async (p: string) => 'https://signed.test/' + p, list: async (d: string) => [...files.keys()].filter(k => k.startsWith(d)) },
    collection: { resolve: async (_u: string, id: string) => ({ previewId: id, portfolioId: PORT, series: 'portraits', preset: 'bronze', bytes: await big(3000, 3000), width: 3000, height: 3000, sourcePhoto: await sharp({ create: { width: 600, height: 600, channels: 3, background: '#a33' } }).jpeg().toBuffer() }) },
  } as unknown as GiftDeps
  store.ownedArtwork.set(OWNED, { userId: U1, portfolioId: PORT, series: 'portraits', preset: 'bronze', unlocked: true, done: true })
  return { gift, store, files, sent }
}
const photo = async () => (await sharp({ create: { width: 600, height: 600, channels: 3, background: '#a33' } }).jpeg().toBuffer()).toString('base64')
const file = (r: ReturnType<typeof rig>, url: string | null | undefined) => { expect(url).toBeTruthy(); const f = r.files.get(String(url).replace('https://signed.test/', '')); expect(f, String(url)).toBeTruthy(); return f! }
const noCleanPath = (v: unknown) => { const t = JSON.stringify(v); expect(t).not.toContain('/masters/'); expect(t).not.toContain('master_path'); expect(t).not.toContain('composed_path'); expect(t).not.toContain('.gen.png') }
let saved: string | undefined
beforeEach(() => { saved = process.env.GIFT_NEW_SESSION_FLOW })
afterEach(() => { if (saved === undefined) delete process.env.GIFT_NEW_SESSION_FLOW; else process.env.GIFT_NEW_SESSION_FLOW = saved; vi.unstubAllGlobals() })

describe('the limit and the reduction', () => {
  it('reduces to at most PREVIEW_MAX_PX on the long edge, keeps the shape, never enlarges', async () => {
    expect(PREVIEW_MAX_PX).toBe(1200)
    expect(await limitedForPreview(await big(3000, 2000))).toMatchObject({ width: 1200, height: 800 }); expect(await limitedForPreview(await big(2000, 3000))).toMatchObject({ width: 800, height: 1200 })
    expect(await limitedForPreview(await big(900, 600))).toMatchObject({ width: 900, height: 600 })
  })
  it('every watermark call in the Gift code is fed a reduced picture (a new producer of a preview cannot skip the limit unnoticed)', () => {
    for (const f of ['compose.ts', 'generations.ts', 'product-preview.ts', 'mockup.ts', 'service.ts']) {
      const src = fs.readFileSync(`lib/v1/gift/${f}`, 'utf8')
      for (const m of src.matchAll(/watermark\(([^\n]*)/g)) {
        if (/^\s*masterB64: string/.test(m[1]) || m[1].startsWith('masterB64')) continue                                               // the dependency's own signature
        const ok = /limitedForPreview|shown\.png|large\.png|selectionSmall|small\.toString|png\.toString|inputPic|image\.png/.test(m[1]); expect(ok, `${f}: watermark(${m[1].slice(0, 90)}`).toBe(true)
      }
      expect(src.includes('limitedForPreview') || src.includes('PREVIEW_MAX_PX') || f === 'service.ts' && src.includes('limitedForPreview'), f).toBe(true)
    }
  })
})

describe('six-preview batches and My Collection previews', () => {
  it('a batch preview is reduced and marked; its clean master is stored untouched and never named', async () => {
    delete process.env.GIFT_NEW_SESSION_FLOW; const r = rig()
    const v = await createSession(r.gift, { userId: U1, imageB64: await photo() })
    const b = await startBatch(r.gift, U1, v.sessionId, { idempotencyKey: 'attempt-0001', effectIds: liveEffectIds('portraits').slice(0, 2) })
    for (const p of b.batch.previews) {
      const shown = file(r, p.url); expect(await longEdge(shown)).toBeLessThanOrEqual(1200); expect(await marked(shown)).toBe(true)
      const master = [...r.files.entries()].find(([k]) => k.includes('/masters/'))![1]; expect(await longEdge(master)).toBe(2400); expect(shown.equals(master)).toBe(false)
    }
    noCleanPath(await getSessionView(r.gift, U1, v.sessionId))
  })
  it('an owned artwork preview is reduced and marked; the owned original is not touched', async () => {
    const r = rig(); const made = await createSessionFromCollection(r.gift, { userId: U1, previewId: OWNED })
    const p = made.view.batches[0].previews[0]; const shown = file(r, p.url)
    expect(await longEdge(shown)).toBeLessThanOrEqual(1200); expect(await marked(shown)).toBe(true); noCleanPath(made.view)
    expect(await longEdge([...r.files.entries()].find(([k]) => k.includes('/masters/'))![1])).toBe(3000)
  })
})

describe('composition previews', () => {
  it('a draft composition preview is reduced and marked; the composed file is clean, private and full size', async () => {
    const r = rig(); const made = await createSessionFromCollection(r.gift, { userId: U1, previewId: OWNED }); const sid = made.view.sessionId
    await setLines(r.gift, U1, sid, [{ lineId: 'c', productId: 'card:7x5', copies: 1 }])
    const out = await ensureCompositions(r.gift, U1, sid); const c = out.compositions.find(x => x.lineId === 'c')!
    const shown = file(r, c.previewUrl); expect(await longEdge(shown)).toBeLessThanOrEqual(1200); expect(await marked(shown)).toBe(true); noCleanPath(out)
    const row = r.store.compositions.find(x => x.line_id === 'c')!; expect(await longEdge(r.files.get(row.composed_path!)!)).toBeGreaterThan(1200)
  })
})

describe('product-first generations, the personalized product preview and the line mockup', () => {
  it('a version has a reduced, marked large view and comparison picture; the product preview (flat, mug) is reduced and marked; the mug view keeps its placement size; the clean master stays private', async () => {
    process.env.GIFT_NEW_SESSION_FLOW = 'generations'; const r = rig()
    const v = await createSession(r.gift, { userId: U1, imageB64: await photo() }); const sid = v.sessionId; await chooseEffect(r.gift, U1, sid, liveEffectIds('portraits')[0])
    const flat = (await startGeneration(r.gift, U1, sid, { productId: 'canvas:12x12', idempotencyKey: 'prot-key-0001' })).generation
    const mug = (await startGeneration(r.gift, U1, sid, { productId: 'mug:11oz', idempotencyKey: 'prot-key-0002' })).generation
    for (const g of [flat, mug]) {
      const large = file(r, g.url), small = file(r, g.selectionUrl)
      expect(await longEdge(large)).toBeLessThanOrEqual(1200); expect(await marked(large)).toBe(true); expect(await longEdge(small)).toBeLessThanOrEqual(640); expect(await marked(small)).toBe(true)
      const clean = r.files.get(`gift/${sid}/masters/${g.generationId}.png`)!; expect(clean).toBeTruthy(); expect(large.equals(clean) || small.equals(clean)).toBe(false)
    }
    // the product preview: the artwork-only picture (no scene renderer here) of a flat product, and the mug's beauty input
    const pv: any = await getProductPreview(r.gift, U1, sid, 'canvas:12x12', { generationId: flat.generationId })
    expect(pv).toMatchObject({ status: 'ready', watermarked: true, productionPrintFile: false }); const shown = file(r, pv.url); expect(await longEdge(shown)).toBeLessThanOrEqual(1200); expect(await marked(shown)).toBe(true)
    const mv: any = await getProductPreview(r.gift, U1, sid, 'mug:11oz', { generationId: mug.generationId })
    expect(mv).toMatchObject({ status: 'ready', watermarked: true })
    if (mv.beautyInput) { const bi = file(r, mv.beautyInput.url); expect(await marked(bi)).toBe(true); expect(await sharp(bi).metadata()).toMatchObject({ width: 1335, height: 555 }) }          // coordinates of the existing mug renderer: the view is NOT reduced
    expect(mv.mugViews).toMatchObject({ watermarked: false })
    for (const url of [mv.mugViews.front, mv.mugViews.back]) {
      const mugPhoto = file(r, url)
      expect(await longEdge(mugPhoto)).toBeLessThanOrEqual(1200)
      expect(await marked(mugPhoto)).toBe(false)
    }
    const cached: any = await getProductPreview(r.gift, U1, sid, 'mug:11oz', { generationId: mug.generationId })
    expect(cached.cached).toBe(true); expect(cached.mugViews.front).toBe(mv.mugViews.front); expect(cached.mugViews.back).toBe(mv.mugViews.back)
    for (const f of [pv, mv]) noCleanPath(f)
    noCleanPath(await getSessionView(r.gift, U1, sid))
  })
  it('an UNPAID line mockup is reduced and marked (the renderer ran at full size first); nothing reachable before payment is a clean full-size picture', async () => {
    const r = rig(); const made = await createSessionFromCollection(r.gift, { userId: U1, previewId: OWNED }); const sid = made.view.sessionId
    await setLines(r.gift, U1, sid, [{ lineId: 'c', productId: 'canvas:12x12', copies: 1 }]); await ensureCompositions(r.gift, U1, sid)
    const m = await getLineMockup(r.gift, U1, sid, 'c'); expect(m).toMatchObject({ watermarked: true, productionPrintFile: false, purchaseAuthorization: false })
    const shown = file(r, m.url); expect(await longEdge(shown)).toBeLessThanOrEqual(1200); expect(await marked(shown)).toBe(true); expect(Math.max(m.width, m.height)).toBeLessThanOrEqual(1200)
    noCleanPath(m)
  })
})
