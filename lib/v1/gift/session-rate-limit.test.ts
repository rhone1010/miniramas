// Photo analysis (session creation) is paid work: every attempt is counted BEFORE the analysis runs, in a ledger that session deletion cannot reset.
// The analyzer, generator and watermark are fakes.

import { describe, it, expect, vi } from 'vitest'
import sharp from 'sharp'
import { createSession, deleteSessionNow, type GiftDeps } from './service'
import { memoryGiftStore } from './store'
import { SESSION_ATTEMPTS } from './policy'

const U1 = '10000000-0000-4000-8000-000000000001', U2 = '20000000-0000-4000-8000-000000000002'
function rig(analyze?: GiftDeps['analyze']) {
  const clock = { now: Date.parse('2026-10-18T10:00:00Z') }
  const store = memoryGiftStore(() => clock.now), files = new Map<string, Buffer>()
  const analyzeFn = vi.fn(analyze ?? (async () => ({ status: 'supported' as const, series: 'portraits' as const, peopleCount: null })))
  const deps: GiftDeps = {
    store, clock: () => clock.now, analyze: analyzeFn, generate: async () => ({ imageB64: '' }), watermark: async () => Buffer.alloc(1),
    storage: { put: async (p, b) => { files.set(p, b) }, get: async p => files.get(p) ?? null, remove: async ps => { for (const p of ps) files.delete(p) }, signedUrl: async () => null },
  }
  return { deps, store, clock, analyze: analyzeFn }
}
let n = 0
const photo = async (k = ++n) => (await sharp({ create: { width: 300, height: 300, channels: 3, background: { r: (k * 37) % 256, g: (k * 91) % 256, b: (k * 53) % 256 } } }).jpeg().toBuffer()).toString('base64')
const make = (r: ReturnType<typeof rig>, user = U1, img?: Promise<string> | string) => Promise.resolve(img ?? photo()).then(b64 => createSession(r.deps, { userId: user, imageB64: b64 }))

describe('session creation analysis limit', () => {
  it('allows twenty attempts per image, blocks the next before analysis, and permits another image', async () => {
    const r = rig(), img = await photo(5000)
    for (let i = 0; i < 20; i++) await make(r, U1, img)
    await expect(make(r, U1, img)).rejects.toMatchObject({ code: 'rate_limited' })
    expect(r.analyze).toHaveBeenCalledTimes(20)
    await make(r, U1, photo(5001))
    r.clock.now += 25 * 3600_000
    await make(r, U1, img)
  })
  it('does not impose the former hourly or daily account-wide caps across images', async () => {
    const r = rig()
    for (let i = 0; i < 35; i++) await make(r)
    expect(r.analyze).toHaveBeenCalledTimes(35)
  })
  it('deletion and failed analyses cannot reset the per-image count', async () => {
    const r = rig(), img = await photo(6000)
    for (let i = 0; i < SESSION_ATTEMPTS.perPhotoDay; i++) { const v = await make(r, U1, img); await deleteSessionNow(r.deps, U1, v.sessionId) }
    await expect(make(r, U1, img)).rejects.toMatchObject({ code: 'rate_limited' })
    const down = rig(async () => { throw Error('analyzer unavailable') })
    for (let i = 0; i < 20; i++) await expect(make(down, U1, img)).rejects.toMatchObject({ code: 'analysis_unavailable' })
    await expect(make(down, U1, img)).rejects.toMatchObject({ code: 'rate_limited' })
  })
  it('is scoped to the account and serializes concurrent requests for the same image', async () => {
    const r = rig(), img = await photo(7000)
    const results = await Promise.allSettled(Array.from({ length: 25 }, () => make(r, U1, img)))
    expect(results.filter(x => x.status === 'fulfilled')).toHaveLength(20)
    await make(r, U2, img)
  })
})
