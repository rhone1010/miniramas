import { afterEach, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import { NextRequest } from 'next/server'

afterEach(() => vi.unstubAllEnvs())
const routes = [
  '../app/api/v1/portfolios/route',
  '../app/api/v1/checkout/route', '../app/api/v1/baskets/route',
  '../app/api/v1/credits/purchase/route', '../app/api/v1/portraits/unlock/route',
  '../app/api/v1/wallpapers/purchase/route', '../app/api/v1/print/checkout/route',
  '../app/api/v1/collection/unlocks/route', '../app/api/v1/collection/unlocks/all/route',
  '../app/api/v1/portfolios/[portfolioId]/unlock-checkout/route',
  '../app/api/v1/gift/preview-pack/checkout/route',
  '../app/api/v1/gift/sessions/[id]/checkout/route',
]
it.each(routes)('blocks direct purchase API before auth, DB or payment calls: %s', async path => {
  vi.stubEnv('FREE_BETA_MODE', 'true')
  const route = await import(path)
  const response = await route.POST(new NextRequest('http://localhost/api/test', { method: 'POST' }), { params: Promise.resolve({ id: 'test', portfolioId: 'test' }) })
  expect(response.status).toBe(403)
  expect(await response.json()).toEqual({ error: 'free_beta_commerce_disabled' })
})
it('keeps every direct Stripe session creation behind the shared guard', () => {
  const files = ['lib/store/checkout.ts', 'lib/store/basket-checkout.ts', 'lib/store/stripe-branding.ts', 'app/api/v1/print/checkout/route.ts']
  for (const file of files) expect(fs.readFileSync(file, 'utf8')).toMatch(/assertCommerceEnabled\(\)\s*(?:const session = await |session = await |return await )stripe\.checkout\.sessions\.create/)
})
