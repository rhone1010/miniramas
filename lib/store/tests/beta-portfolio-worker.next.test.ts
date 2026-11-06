import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase } from './helpers/fake-supabase'
const h = vi.hoisted(() => ({ fake: null as any, user: vi.fn(), clean: vi.fn(), ledger: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ get supabaseAdmin() { return h.fake.sb }, supabase: {} }))
vi.mock('@/lib/store/auth', () => ({ getUser: h.user }))
vi.mock('@/lib/store/internal-fetch', () => ({ internalBaseUrl: () => 'http://localhost', internalHeaders: (v: any) => v }))
vi.mock('@/lib/store/preview', () => ({ storeCleanOriginal: h.clean, recordPreview: h.ledger, lockedPreviewPath: () => 'locked.jpg', PREVIEW_BUCKET: 'previews', LOCKED_PREVIEW_QUALITY: 90 }))
vi.mock('@/lib/v1/foyer/foyer-watermark', () => ({ bakeFoyerWatermark: async () => Buffer.from('image').toString('base64') }))
vi.mock('sharp', () => ({ default: () => ({ toColourspace: () => ({ jpeg: () => ({ toBuffer: async () => Buffer.from('locked') }) }) }) }))
import { renderOnePortfolioItem } from '../portfolio-render'
import { POST as dispatch } from '@/app/api/v1/portfolios/[portfolioId]/dispatch/route'
function world(origin = 'beta', delivery = 'preview') {
  h.fake = fakeSupabase({ tables: {
    portfolios: [{ id: 'pf', user_id: 'owner', origin, status: 'generating', series: 'portraits', delivery, aspect_ratio: '4:3', source_image: 'photo', composition: {}, free_unlocks: 0 }],
    portfolio_items: [{ id: 'item', portfolio_id: 'pf', slot: 0, preset: 'bronze', status: 'rendering', rendering_started_at: '2026-11-05T00:00:00Z', attempts: 0 }],
  } })
}
beforeEach(() => {
  vi.stubEnv('FREE_BETA_MODE','true'); h.user.mockReset().mockResolvedValue({ id: 'owner' })
  h.clean.mockReset().mockResolvedValue('clean.png'); h.ledger.mockReset().mockResolvedValue(true); world()
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
it('shared worker stops queued/retried beta work after beta closes, before any AI request', async () => {
  vi.stubEnv('FREE_BETA_MODE','false'); const fetch = vi.fn(); vi.stubGlobal('fetch',fetch)
  await renderOnePortfolioItem('item'); expect(fetch).not.toHaveBeenCalled()
  expect(h.fake.row('portfolio_items','item')).toMatchObject({ status: 'failed', error: 'beta_studio_closed' })
})
it.each([['beta','preview','true'],['discovery','purchased','false'],['discovery','preview','false']])('worker preserves composition and lock status for %s/%s', async (origin,delivery,beta) => {
  world(origin,delivery); vi.stubEnv('FREE_BETA_MODE',beta)
  const fetch = vi.fn().mockResolvedValue(Response.json({ result: { ok: true, image_b64: 'aW1hZ2U=' } })); vi.stubGlobal('fetch',fetch)
  await renderOnePortfolioItem('item')
  expect(fetch).toHaveBeenCalledOnce()
  const body = JSON.parse(fetch.mock.calls[0][1].body)
  expect(body.output_aspect_ratio).toBe(origin === 'beta' || delivery === 'purchased' ? '4:3' : undefined)
  expect(body.preset_id).toBe('bronze')
  expect(h.fake.row('portfolio_items','item').status).toBe('done')
  expect(h.ledger.mock.calls[0][1].unlockedAt === null).toBe(delivery !== 'purchased')
})
const runDispatch = () => dispatch(new NextRequest('http://localhost/api/test',{ method:'POST' }),{params:Promise.resolve({portfolioId:'pf'})})
it('dispatch rejects a different owner', async () => {
  h.user.mockResolvedValue({ id:'other' }); expect((await runDispatch()).status).toBe(403)
})
it('dispatch rejects anonymous callers', async () => {
  h.user.mockResolvedValue(null); expect((await runDispatch()).status).toBe(401)
})
it('dispatch rejects explicitly marked beta portfolios after beta closes', async () => {
  vi.stubEnv('FREE_BETA_MODE','false'); expect((await runDispatch()).status).toBe(403)
})
it.each([['beta','true'],['discovery','false']])('dispatch retains existing fan-out for authorized %s work', async (origin,beta) => {
  world(origin); vi.stubEnv('FREE_BETA_MODE',beta)
  h.fake.row('portfolio_items','item').status='pending'
  const fetch=vi.fn().mockResolvedValue(Response.json({rendered:true})); vi.stubGlobal('fetch',fetch)
  const response=await runDispatch(); expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({dispatched:1,rendered:1})
  expect(fetch).toHaveBeenCalledOnce()
})
