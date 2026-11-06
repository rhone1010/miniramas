import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
const h = vi.hoisted(() => ({ user: vi.fn(), rpc: vi.fn(), paid: vi.fn() }))
vi.mock('@/lib/store/auth', () => ({ getUser: h.user }))
vi.mock('@/lib/supabase', () => ({ supabaseAdmin: { rpc: h.rpc } }))
vi.mock('@/lib/store/portfolio-checkout', async importOriginal => ({
  ...await importOriginal<any>(), createPortfolioCheckout: h.paid,
}))
import { POST } from '@/app/api/v1/portfolios/route'
import { GROUPS_EFFECTS } from '@/lib/v1/groups/groups-effects'
import { PETS_35 } from '@/lib/v1/pets/pets-catalog-35'
const ID = 'a58bfe15-5799-4a12-9876-666111222333'
const input = () => ({ beta: true, requestId: ID, series: 'portraits', selectedEffectIds: ['bronze'], sourceImageRef: 'test-photo', aspect_ratio: '4:3', clientPriceUsd: 2.99 })
const post = (data: any) => POST(new NextRequest('http://localhost/api/v1/portfolios', { method: 'POST', body: JSON.stringify(data) }))
beforeEach(() => {
  vi.stubEnv('FREE_BETA_MODE', 'true'); h.user.mockReset().mockResolvedValue({ id: 'owner' })
  h.rpc.mockReset().mockResolvedValue({ data: ID, error: null }); h.paid.mockReset().mockResolvedValue({ portfolioId: 'paid-id', clientSecret: 'test-secret', sessionId: 'test-session' })
})
afterEach(() => vi.unstubAllEnvs())
it.each(['portraits','pets','groups'])('authenticated %s beta creation uses only the atomic RPC', async series => {
  const selectedEffectIds = series === 'pets' ? [Object.keys(PETS_35)[0]] : series === 'groups' ? [Object.keys(GROUPS_EFFECTS)[0]] : ['bronze']
  const response = await post({ ...input(), userId: 'attacker', series, selectedEffectIds, aspect_ratio: series === 'groups' ? '3:2' : '4:3' })
  expect(response.status).toBe(200); expect(await response.json()).toEqual({ beta: true, portfolioId: ID })
  expect(h.rpc).toHaveBeenCalledWith('beta_create_studio_portfolio', expect.objectContaining({ p_id: ID, p_user: 'owner', p_series: series }))
  expect(h.paid).not.toHaveBeenCalled()
})
it('refuses unauthenticated beta calls before database access', async () => {
  h.user.mockResolvedValue(null); expect((await post(input())).status).toBe(401); expect(h.rpc).not.toHaveBeenCalled()
})
it('old checkout requests remain blocked in beta', async () => {
  expect((await post({ ...input(), beta: false })).status).toBe(403); expect(h.paid).not.toHaveBeenCalled(); expect(h.rpc).not.toHaveBeenCalled()
})
it('after beta closes an explicit beta request never falls through to payment', async () => {
  vi.stubEnv('FREE_BETA_MODE', 'false'); expect((await post(input())).status).toBe(403)
  expect(h.rpc).not.toHaveBeenCalled(); expect(h.paid).not.toHaveBeenCalled()
})
it('normal paid requests retain the checkout path and returned Stripe fields', async () => {
  vi.stubEnv('FREE_BETA_MODE', 'false'); const response = await post({ ...input(), beta: undefined })
  expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ clientSecret: 'test-secret', sessionId: 'test-session', portfolioId: 'paid-id' })
  expect(h.paid).toHaveBeenCalledWith(expect.objectContaining({ userId: 'owner', clientPriceUsd: 2.99 })); expect(h.rpc).not.toHaveBeenCalled()
})
it.each([{ requestId: '' }, { sourceImageRef: '' }, { selectedEffectIds: ['no-such-effect'] }, { selectedEffectIds: ['bronze','bronze','bronze','bronze'] }, { series: 'halloween' }])('rejects invalid beta input %j without creating anything', async patch => {
  expect((await post({ ...input(), ...patch })).status).toBe(400); expect(h.rpc).not.toHaveBeenCalled(); expect(h.paid).not.toHaveBeenCalled()
})
it('a missing migration fails without falling back to checkout', async () => {
  h.rpc.mockResolvedValue({ data: null, error: { message: 'function not found' } })
  expect((await post(input())).status).toBe(500); expect(h.paid).not.toHaveBeenCalled()
})
