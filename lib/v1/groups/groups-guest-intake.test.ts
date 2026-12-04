// Groups' guest photo intake: the ration and the age rule, with the database and
// the vision calls replaced.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sharp from 'sharp'

const { claim, analyze } = vi.hoisted(() => ({ claim: vi.fn(), analyze: vi.fn() }))
vi.mock('@/lib/v1/foyer/foyer-allowance', () => ({ claimIntake: claim }))
vi.mock('@/lib/v1/groups/groups-refine', () => ({ analyzeSourceSet: analyze }))
vi.mock('@/lib/shared/upload-routing', () => ({ analyzeUploadRouting: async () => null }))
vi.mock('@/lib/v1/foyer/foyer-source', async actual => ({ ...(await actual() as object), foyerDb: () => ({}) }))

import { POST } from '@/app/api/v1/groups/foyer/intake/route'

let photo = ''
const call = (body: unknown) => POST(new Request('https://example.test/api/v1/groups/foyer/intake', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}) as any)
const send = () => call({ source_images_b64: [photo] })

const examined = (ages: Array<[string, number]>) => ({
  per_photo: [{ photo_index: 0, width: 800, height: 600, sharpness: 'good', lighting: 'good', concerns: [],
    faces: ages.map(([age_class, age_confidence], i) => ({ face_index: i, size_pct: 30, size_px: 200, age_class, age_confidence })) }],
  total_subjects: ages.length, verdict: 'green', smallest_face_min_dim_px: ages.length ? 200 : null, photo_count: 1,
})

beforeEach(async () => {
  photo = (await sharp({ create: { width: 40, height: 30, channels: 3, background: '#888' } }).jpeg().toBuffer()).toString('base64')
  vi.stubEnv('FOYER_HMAC_SECRET', 'x'.repeat(40))
  vi.stubEnv('OPENAI_API_KEY', 'test')
  claim.mockReset().mockResolvedValue('ok')
  analyze.mockReset().mockResolvedValue(examined([['adult', 9], ['adult', 9]]))
})
afterEach(() => vi.unstubAllEnvs())

describe('/api/v1/groups/foyer/intake', () => {
  it('answers a guest with the signed-in analysis, after claiming one intake', async () => {
    const res = await send()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toMatchObject({ ok: true, age_policy: 'allowed', subject_count: 2, nothing_to_craft: false })
    expect(claim).toHaveBeenCalledTimes(1)
  })

  it.each(['infant', 'child', 'teen'])('refuses a confidently detected %s, adults present or not', async age => {
    analyze.mockResolvedValue(examined([['adult', 9], [age, 8]]))
    const res = await send()
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ ok: false, code: 'age_restricted' })
  })

  it('treats a face the analysis did not read as unknown, never as a confirmed adult', async () => {
    analyze.mockResolvedValue({ ...examined([['adult', 9]]), total_subjects: 3 })
    expect((await (await send()).json()).age_policy).toBe('uncertain')
  })

  it('skips the ration on a Preview deployment only, as Portraits and Pets do; the age rule still runs', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    claim.mockResolvedValue('capped')
    expect((await send()).status).toBe(200)
    analyze.mockResolvedValue(examined([['child', 9]]))
    expect((await send()).status).toBe(403)
    expect(claim).not.toHaveBeenCalled()
  })

  it('stays on the ration in Production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    claim.mockResolvedValue('capped')
    expect((await send()).status).toBe(429)
    expect(analyze).not.toHaveBeenCalled()
  })

  it('makes no vision call when the ration cannot be checked', async () => {
    claim.mockResolvedValue('unavailable')
    expect((await send()).status).toBe(503)
    vi.stubEnv('FOYER_HMAC_SECRET', '')
    expect((await send()).status).toBe(503)
    expect(analyze).not.toHaveBeenCalled()
  })

  it('accepts nothing when the examination fails', async () => {
    analyze.mockRejectedValue(new Error('down'))
    const res = await send()
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ ok: false, status: 'unavailable' })
  })

  it('takes exactly one readable photograph, and spends no claim on anything else', async () => {
    for (const body of [{}, { source_images_b64: [] }, { source_images_b64: [photo, photo] }, { source_images_b64: ['bm90IGFuIGltYWdl'] }]) {
      expect((await call(body)).status).toBe(400)
    }
    expect(claim).not.toHaveBeenCalled()
  })
})
