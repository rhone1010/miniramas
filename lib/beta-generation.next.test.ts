import { afterEach, expect, it, vi } from 'vitest'
import { generateMaster } from './v1/gift/real'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
it.each(['portraits', 'pets', 'groups'] as const)('beta leaves %s generation dispatch available', async series => {
  vi.stubEnv('FREE_BETA_MODE', 'true')
  const fetch = vi.fn().mockResolvedValue(Response.json({ result: { ok: true, image_b64: 'existing-test-result' } }))
  vi.stubGlobal('fetch', fetch)
  const result = await generateMaster({ series, sourceB64: 'test-photo', effectId: 'marionettes', aspect: '21:9', userId: 'test-user', peopleCount: 5, mugPanorama: true })
  expect(result.imageB64).toBe('existing-test-result')
  expect(fetch).toHaveBeenCalledOnce()
  expect(String(fetch.mock.calls[0][0])).toContain(`/api/v1/${series}/generate`)
})
it.each(['portraits', 'pets', 'groups'] as const)('records a provider funds refusal for %s without inventing artwork or retrying in the adapter', async series => {
  vi.stubEnv('FREE_BETA_MODE', 'true')
  const fetch = vi.fn().mockResolvedValue(Response.json({ result: { ok: false, fatal_error: 'Replicate 402: insufficient credit', error_code: 'nb2_failed' } }, { status: 500 }))
  vi.stubGlobal('fetch', fetch)
  await expect(generateMaster({ series, sourceB64: 'test-photo', effectId: 'marionettes', aspect: '21:9', userId: 'test-user', peopleCount: 5, mugPanorama: true })).rejects.toThrow('insufficient credit')
  expect(fetch).toHaveBeenCalledOnce()
})
