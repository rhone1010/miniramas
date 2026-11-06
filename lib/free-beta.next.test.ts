import { afterEach, describe, expect, it, vi } from 'vitest'
import { freeBetaMode, assertCommerceEnabled, betaCommerceResponse } from './free-beta.next'
import { GET } from '../app/api/v1/runtime-config/route'
import { createBrandedSession } from './store/stripe-branding'
import { createOrder, getOrder } from './v1/print/prodigi-client'

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
describe('FREE_BETA_MODE', () => {
  it.each(['false'])('allows normal commerce only for %s', async value => {
    vi.stubEnv('FREE_BETA_MODE', value)
    expect(freeBetaMode()).toBe(false); expect(betaCommerceResponse()).toBeNull()
    expect(assertCommerceEnabled).not.toThrow()
    const create = vi.fn().mockResolvedValue({ id: 'test-session' })
    await createBrandedSession({ checkout: { sessions: { create } } } as any, { mode: 'payment' })
    expect(create).toHaveBeenCalledOnce()
    expect(await GET().json()).toEqual({ freeBetaMode: false })
  })
  it.each([undefined, '', 'true', 'FALSE', 'invalid'])('fails closed for %s', value => {
    vi.stubEnv('FREE_BETA_MODE', value)
    expect(freeBetaMode()).toBe(true)
    expect(betaCommerceResponse()?.status).toBe(403)
    expect(assertCommerceEnabled).toThrow('free_beta_commerce_disabled')
  })
  it('blocks checkout and manufacturing before any external call; existing orders remain readable', async () => {
    vi.stubEnv('FREE_BETA_MODE', 'true')
    vi.stubEnv('PRODIGI_ENV', 'sandbox'); vi.stubEnv('PRODIGI_KEY_SANDBOX', 'dummy')
    const create = vi.fn(), fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ outcome: 'Ok', order: { id: 'existing' } })))
    vi.stubGlobal('fetch', fetch)
    await expect(createBrandedSession({ checkout: { sessions: { create } } } as any, { mode: 'payment' })).rejects.toThrow('free_beta_commerce_disabled')
    await expect(createOrder({} as any)).rejects.toThrow('free_beta_commerce_disabled')
    expect(create).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled()
    expect(betaCommerceResponse()?.status).toBe(403)
    expect(await GET().json()).toEqual({ freeBetaMode: true })
    expect(GET().headers.get('cache-control')).toBe('no-store')
    await getOrder('existing'); expect(fetch).toHaveBeenCalledOnce()
    vi.stubEnv('FREE_BETA_MODE', 'false')
    fetch.mockResolvedValue(new Response(JSON.stringify({ outcome: 'Ok', order: { id: 'normal' } })))
    await createOrder({} as any); expect(fetch).toHaveBeenCalledTimes(2)
  })
})
