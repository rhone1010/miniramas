// Legacy (six-preview) Gift sessions and the mug: a NEWLY CONFIGURED, UNPAID mug uses the existing mug_single_panel_v2 contract end to end (preview, beauty input and placement, composition, what checkout freezes),
// while a mug that is already on an order, or already has a composition, keeps the layout it was made in. Nothing is generated, paid, rendered by a new renderer or sent to a lab.

import { describe, it, expect, vi } from 'vitest'
import sharp from 'sharp'
import { createSession, startBatch, setLines, type GiftDeps } from './service'
import { memoryGiftStore } from './store'
import { selectArtwork, ensureCompositions } from './compose'
import { getProductPreview } from './product-preview'
import { realSceneRenderer } from './mockup-real'
import { freezeLine } from './frozen'
import { legacyMugLayoutFor, layoutOfPlan } from './mug-layout'
import { allProducts } from '../print/catalog'
import { MUG, MUG_SINGLE_PANEL, MUG_SINGLE_PANEL_V2, mugSinglePanelPlacement } from '../print/production-profiles'
import type { SceneRenderer } from './scenes'
import type { MockupRenderer } from './mockup'
import { effectsFor } from './test-effects'

const U1 = '10000000-0000-4000-8000-000000000001'
const MUG_ID = 'mug:11oz'
const mugProduct = () => allProducts().find(p => p.productId === MUG_ID)!

function rig() {
  const store = memoryGiftStore(), files = new Map<string, Buffer>()
  const generate = vi.fn(async () => ({ imageB64: (await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#3a6' } }).png().toBuffer()).toString('base64') }))
  const watermark = vi.fn(async (b64: string) => sharp(Buffer.from(b64, 'base64')).jpeg({ quality: 95 }).toBuffer())
  const sceneRender = vi.fn(async () => ({ png: await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#789' } }).png().toBuffer(), width: 2048, height: 2048, templateRevision: 'scene-rev-1', visualizationKey: 'svk', metadata: {} }))
  const scenes: SceneRenderer = { describe: id => realSceneRenderer.describe(id), revision: vi.fn(async () => 'scene-rev-1'), render: sceneRender }
  const mockup: MockupRenderer = { revision: vi.fn(async () => 'cal-rev-1'), render: vi.fn() as any, scenes }
  const compose = vi.fn(async (i: { mugLayout?: string }) => {
    const side = i.mugLayout ? 1034 : 910                                           // what composeWithPrintShop produces for the layout asked for
    return { image: await sharp({ create: { width: side, height: side, channels: 3, background: '#3a6' } }).png().toBuffer(), width: side, height: side, fit: 'exact' as const, outpainted: false }
  })
  const deps = {
    store, generate, watermark, compose, mockup, draftCompositions: true,
    storage: { put: async (p: string, b: Buffer) => { files.set(p, b) }, get: async (p: string) => files.get(p) ?? null, remove: vi.fn(async (ps: string[]) => { for (const p of ps) files.delete(p) }), signedUrl: async (p: string, s: number) => (files.has(p) ? `https://signed.test/${p}?ttl=${s}` : null), list: async (prefix: string) => [...files.keys()].filter(k => k.startsWith(prefix)) },
    analyze: async () => ({ status: 'supported', series: 'portraits', peopleCount: null }), kick: vi.fn(async () => ({})),
  } as unknown as GiftDeps
  return { deps, store, files, generate, watermark, sceneRender, compose }
}
async function withFavorite(r: ReturnType<typeof rig>) {
  const photo = (await sharp({ create: { width: 600, height: 600, channels: 3, background: '#a33' } }).jpeg().toBuffer()).toString('base64')
  const v = await createSession(r.deps, { userId: U1, imageB64: photo })
  const b = await startBatch(r.deps, U1, v.sessionId, { idempotencyKey: 'idem-key-1', effectIds: effectsFor(1, v.source.series) })
  await selectArtwork(r.deps, U1, v.sessionId, b.batch.previews[0].previewId)
  return { sid: v.sessionId, fav: b.batch.previews[0].previewId }
}
/** An order on the session whose mug item was frozen with (or without) a layout. */
async function orderWithMugItem(r: ReturnType<typeof rig>, sid: string, extra: { mugLayout?: string } = {}) {
  await setLines(r.deps, U1, sid, [{ lineId: 'm', productId: MUG_ID, copies: 1 }])
  const p = mugProduct(), id = 'order-' + sid.slice(0, 8)
  r.store.orders.set(id, { id, status: 'created', paid_at: null, stripe_session_id: 'cs_test_' + sid.slice(0, 12), stripe_payment_intent: null, retail_total_cents: 1000, retail_shipping_cents: 500,
    items: [{ renderId: 'r', renderUrl: '', size: p.size, finish: 'mug', copies: 1, sku: p.sku, retailCents: p.retailCents!, frozen: freezeLine(p, 0, 'v', extra) }] as any, prodigi_order_id: null, placed_at: null } as any)
  await r.store.linkOrder(sid, U1, id, 'v1')
  return id
}
const inputFile = (r: ReturnType<typeof rig>) => [...r.files.entries()].find(([k]) => k.includes('/product-previews/') && k.includes('-input-'))
/** The mug view the browser composites: white outside the one panel, picture inside it. */
async function viewStats(buf: Buffer, rect: { x: number; y: number; w: number; h: number }) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let outsideNonWhite = 0, insideNonWhite = 0, outside = 0
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * 3, white = data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245
    const inside = x >= rect.x + 2 && x < rect.x + rect.w - 2 && y >= rect.y + 2 && y < rect.y + rect.h - 2, near = x >= rect.x - 3 && x < rect.x + rect.w + 3 && y >= rect.y - 3 && y < rect.y + rect.h + 3
    if (inside) { if (!white) insideNonWhite++ } else if (!near) { outside++; if (!white) outsideNonWhite++ }
  }
  return { width: info.width, height: info.height, outside, outsideNonWhite, insideNonWhite }
}

describe('the layout decision (pure)', () => {
  it('follows the record: a frozen item first, then a composition, else the new layout', () => {
    expect(legacyMugLayoutFor({})).toBe(MUG_SINGLE_PANEL_V2)                                                                      // new, unpaid, nothing made yet
    expect(legacyMugLayoutFor({ item: { frozen: { mugLayout: MUG_SINGLE_PANEL_V2 } } })).toBe(MUG_SINGLE_PANEL_V2)              // newly configured when frozen
    expect(legacyMugLayoutFor({ item: { frozen: { composition: { layout: MUG_SINGLE_PANEL } } } })).toBe(MUG_SINGLE_PANEL)      // a reviewed composition pinned at checkout
    expect(legacyMugLayoutFor({ item: { frozen: { composition: { layout: MUG_SINGLE_PANEL }, mugLayout: MUG_SINGLE_PANEL_V2 } } })).toBe(MUG_SINGLE_PANEL)          // the pin wins
    expect(legacyMugLayoutFor({ item: { frozen: {} } })).toBeNull()                                                              // sold before layouts were recorded: the old two-face layout
    expect(legacyMugLayoutFor({ item: { frozen: undefined } })).toBeNull()
    expect(legacyMugLayoutFor({ item: { frozen: { mugLayout: 'something_else' } } })).toBeNull()
    expect(legacyMugLayoutFor({ composition: { plan: { layout: MUG_SINGLE_PANEL_V2 } } })).toBe(MUG_SINGLE_PANEL_V2)
    expect(legacyMugLayoutFor({ composition: { plan: {} } })).toBeNull()                                                         // composed before layouts were recorded
    expect(layoutOfPlan({ layout: MUG_SINGLE_PANEL })).toBe(MUG_SINGLE_PANEL); expect(layoutOfPlan(undefined)).toBeNull()
  })
})

describe('legacy product-preview of a newly configured, unpaid mug', () => {
  it('uses mug_single_panel_v2: the beauty input is the single-panel view, with its placement, and nothing is washed or duplicated', async () => {
    const r = rig(); const { sid, fav } = await withFavorite(r)
    const gens = r.generate.mock.calls.length, compBefore = r.store.compositions.length
    const v: any = await getProductPreview(r.deps, U1, sid, MUG_ID)
    expect(v).toMatchObject({ status: 'ready', productId: MUG_ID, favoriteId: fav, watermarked: true, productionPrintFile: false, purchaseAuthorization: false })
    expect(v.beauty?.sceneId).toBeTruthy()
    const place = mugSinglePanelPlacement('square', MUG_SINGLE_PANEL_V2)
    expect(v.beautyInput).toMatchObject({ kind: 'mug_full_wrap_view', favoriteId: fav, width: place.viewPx.w, height: place.viewPx.h, placement: { layout: 'mug_single_panel_v2', layoutVersion: 2, composition: 'square', face: 'front', handle: 'right', reverse: 'white', panelPx: { w: 1034, h: 1034 }, rectPx: place.rectPx, viewRectPx: place.viewRectPx } })
    expect(v.beautyInput.generationId).toBeUndefined(); expect(v.beautyInput.sha256).toBeUndefined()          // a legacy request carries the favorite, not a generation
    expect(v.beautyInput.url).toMatch(/\/product-previews\/mug_11oz-input-[0-9a-f]{16}\.jpg/)
    const file = inputFile(r)!; expect(file).toBeTruthy()
    const s = await viewStats(file[1], place.viewRectPx)
    expect([s.width, s.height]).toEqual([place.viewPx.w, place.viewPx.h])
    expect(s.insideNonWhite).toBeGreaterThan(place.viewRectPx.w * place.viewRectPx.h * 0.9)                    // the picture fills its panel
    expect(s.outsideNonWhite).toBe(0)                                                                           // white everywhere else: no wash, no second copy on the reverse
    expect(r.generate.mock.calls.length).toBe(gens); expect(r.store.compositions.length).toBe(compBefore)      // no generation, no composition
  })
  it('re-signs the stored input on a repeat and renders nothing', async () => {
    const r = rig(); const { sid } = await withFavorite(r)
    const a: any = await getProductPreview(r.deps, U1, sid, MUG_ID); const marks = r.watermark.mock.calls.length, scenes = r.sceneRender.mock.calls.length
    const b: any = await getProductPreview(r.deps, U1, sid, MUG_ID)
    expect(b.cached).toBe(true); expect(b.beautyInput.placement).toEqual(a.beautyInput.placement); expect(b.beautyInput.url.split('?')[0]).toBe(a.beautyInput.url.split('?')[0])
    expect(r.watermark.mock.calls.length).toBe(marks); expect(r.sceneRender.mock.calls.length).toBe(scenes)
  })
  it('other products on a legacy request are unchanged: no beauty input, no placement', async () => {
    const r = rig(); const { sid } = await withFavorite(r)
    const v: any = await getProductPreview(r.deps, U1, sid, 'canvas:8x8')
    expect(v.status).toBe('ready'); expect(v.beautyInput).toBeUndefined(); expect(v.beauty).toBeUndefined()
  })
})

describe('legacy mugs that already exist keep the layout they were made in', () => {
  it('a mug frozen on an order before layouts were recorded renders as before: no single-panel input, no placement', async () => {
    const r = rig(); const { sid } = await withFavorite(r); await orderWithMugItem(r, sid)
    const v: any = await getProductPreview(r.deps, U1, sid, MUG_ID)
    expect(v.status).toBe('ready'); expect(v.beautyInput).toBeUndefined(); expect(v.beauty).toBeUndefined(); expect(inputFile(r)).toBeUndefined()
  })
  it('a mug frozen as newly configured gets the same single-panel answer as an unpaid one', async () => {
    const r = rig(); const { sid } = await withFavorite(r); await orderWithMugItem(r, sid, { mugLayout: MUG_SINGLE_PANEL_V2 })
    const v: any = await getProductPreview(r.deps, U1, sid, MUG_ID)
    expect(v.beautyInput.placement).toMatchObject({ layout: 'mug_single_panel_v2', panelPx: { w: 1034, h: 1034 } })
  })
  it('a composition made before layouts were recorded keeps the old layout; one made in v1 keeps v1', async () => {
    const r = rig(); const { sid, fav } = await withFavorite(r)
    await setLines(r.deps, U1, sid, [{ lineId: 'm', productId: MUG_ID, copies: 1 }])
    const row = (plan: Record<string, unknown>, repair_seq = 0) => r.store.insertComposition({ session_id: sid, line_id: 'm', preview_id: fav, attempt: 1, status: 'ready', composed_path: 'c.png', preview_path: 'c.jpg', width: 910, height: 910, geometry_key: 'a1000', method: 'deterministic', source_composition_id: null,
      generation_mode: 'none', generation_aspect: null, nb21_calls: 0, outpaint_calls: 0, cost_usd_est: null, plan, repair_seq } as any)
    const old = await row({ fit: 'exact', sku: mugProduct().sku })
    expect(((await getProductPreview(r.deps, U1, sid, MUG_ID)) as any).beautyInput).toBeUndefined()
    await r.store.patchComposition(old.id, { status: 'superseded' })
    await row({ fit: 'exact', sku: mugProduct().sku, layout: MUG_SINGLE_PANEL, composition: 'square', placement: mugSinglePanelPlacement('square', MUG_SINGLE_PANEL) }, 1)
    const v1: any = await getProductPreview(r.deps, U1, sid, MUG_ID)
    expect(v1.beautyInput.placement).toMatchObject({ layout: 'mug_single_panel', layoutVersion: 1, panelPx: { w: MUG.panel.w, h: MUG.panel.h } })
  })
})

describe('legacy mug composition and checkout', () => {
  it('a newly configured mug is composed as the v2 panel (1034) and records layout, composition and placement; an old order item composes as before', async () => {
    const fresh = rig(); const f = await withFavorite(fresh); await setLines(fresh.deps, U1, f.sid, [{ lineId: 'm', productId: MUG_ID, copies: 1 }])
    await ensureCompositions(fresh.deps, U1, f.sid)
    expect(fresh.compose.mock.calls[0][0]).toMatchObject({ finish: 'mug', mugLayout: 'mug_single_panel_v2' })
    expect(fresh.store.compositions[0]).toMatchObject({ width: 1034, height: 1034, plan: { layout: 'mug_single_panel_v2', composition: 'square', placement: mugSinglePanelPlacement('square', MUG_SINGLE_PANEL_V2) } })
    expect(fresh.generate.mock.calls.length).toBe(6)                                                              // only the six previews the customer asked for earlier: composing generated nothing

    const old = rig(); const o = await withFavorite(old); await orderWithMugItem(old, o.sid)
    await ensureCompositions(old.deps, U1, o.sid)
    expect(old.compose.mock.calls[0][0].mugLayout).toBeUndefined()
    expect(old.store.compositions[0]).toMatchObject({ width: 910, height: 910 }); expect(layoutOfPlan(old.store.compositions[0].plan)).toBeNull()
  })
})
