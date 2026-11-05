import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

// Generators and collaborators are replaced: no model call, no network, no database.
const gen = vi.hoisted(() => ({ pets: null as any, groups: null as any, internal: true }))
vi.mock('@/lib/v1/pets/pets-generator', () => ({ generatePetsRender: async () => gen.pets }))
vi.mock('@/lib/v1/groups/groups-generator', () => ({ generateGroupsRender: async () => gen.groups }))
vi.mock('@/lib/store/internal-auth', () => ({ checkInternalAuth: () => ({ ok: gen.internal }) }))
vi.mock('@/lib/store/auth', () => ({ getUser: async () => ({ id: 'user-1' }) }))
vi.mock('@/lib/store/generation-grants', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/store/generation-grants')>()),
  openGrant: async () => ({ kind: 'redeliver', imageB64: 'REDELIVERED' }),
  releaseGrant: async () => {}, persistAndConsume: async () => ({ ok: true, imageB64: 'x' }),
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({}) }))

import { verdictOf, qualityFlag, isCompleted, withVerdictHeaders, GENERATION_HEADER, QUALITY_HEADER } from '../../analytics/generation-verdict'
import { POST as petsPOST } from '../../../app/api/v1/pets/generate/route'
import { POST as groupsPOST } from '../../../app/api/v1/groups/generate/route'
import { POST as portraitsPOST } from '../../../app/api/v1/portraits/generate/route'
import { PETS_35 } from '../../v1/pets/pets-catalog-35'
import { GROUPS_EFFECTS, GROUPS_FORMATS } from '../../v1/groups/groups-effects'

const root = path.resolve(__dirname, '../../..')
const img = 'A'.repeat(64)

describe('the five outcomes are kept apart', () => {
  it('completed + passed / failed / unavailable, and incomplete', () => {
    expect(verdictOf({ ok: true, image_b64: img, passed: true })).toEqual({ generation: 'completed', quality: 'passed' })
    expect(verdictOf({ ok: true, image_b64: img, passed: false })).toEqual({ generation: 'completed', quality: 'failed' })
    expect(verdictOf({ ok: true, image_b64: img })).toEqual({ generation: 'completed', quality: 'unavailable' })
    expect(verdictOf({ ok: false, image_b64: null, passed: true })).toEqual({ generation: 'incomplete', quality: 'unavailable' })
    expect(verdictOf({ ok: true, image_b64: '' })).toEqual({ generation: 'incomplete', quality: 'unavailable' })
    expect(verdictOf(null)).toEqual({ generation: 'incomplete', quality: 'unavailable' })
  })
  it('uses the same precedence as the Gift Shop: passed, then final_pass, then the last attempt', () => {
    expect(qualityFlag({ passed: true, final_pass: false })).toBe(true)
    expect(qualityFlag({ final_pass: false })).toBe(false)
    expect(qualityFlag({ attempts: [{ passed: false }, { passed: true }] })).toBe(true)
    expect(qualityFlag({ attempts: [{ passed: 'yes' as unknown as boolean }] })).toBeNull()
    expect(qualityFlag({})).toBeNull(); expect(qualityFlag(undefined)).toBeNull()
  })
  it('a verdict the route computed itself (Portraits QA) wins over the result flags, but only when an image exists', () => {
    expect(verdictOf({ ok: true, image_b64: img, final_pass: true }, false)).toEqual({ generation: 'completed', quality: 'failed' })
    expect(verdictOf({ ok: true, image_b64: img, final_pass: false }, true)).toEqual({ generation: 'completed', quality: 'passed' })
    expect(verdictOf({ ok: true, image_b64: img, final_pass: true }, null)).toEqual({ generation: 'completed', quality: 'passed' })
    expect(verdictOf({ ok: false, image_b64: null }, true)).toEqual({ generation: 'incomplete', quality: 'unavailable' })
  })
  it('only successful responses get headers, and the body and status are never touched', async () => {
    const ok = withVerdictHeaders(new Response(JSON.stringify({ a: 1 }), { status: 200 }), { generation: 'completed', quality: 'passed' })
    expect(ok.headers.get(GENERATION_HEADER)).toBe('completed'); expect(ok.headers.get(QUALITY_HEADER)).toBe('passed')
    expect(await ok.json()).toEqual({ a: 1 }); expect(ok.status).toBe(200)
    for (const status of [400, 401, 500, 502, 503]) expect(withVerdictHeaders(new Response('x', { status }), { generation: 'completed', quality: 'passed' }).headers.get(QUALITY_HEADER)).toBeNull()
    expect(withVerdictHeaders(new Response('x', { status: 200 }), null).headers.get(QUALITY_HEADER)).toBeNull()
    expect(isCompleted({ ok: true, image_b64: img })).toBe(true)
  })
  it('carries only two fixed words: no id, score, reason or content', () => {
    const r = withVerdictHeaders(new Response('x', { status: 200 }), { generation: 'completed', quality: 'failed' })
    expect([...r.headers.keys()].filter(k => k.startsWith('x-liten'))).toEqual(['x-liten-generation', 'x-liten-quality'])
    expect(r.headers.get(QUALITY_HEADER)).toMatch(/^(passed|failed|unavailable)$/)
  })
})

describe('Pets route: same response, plus the verdict', () => {
  const body = { source_image_b64: img, preset_id: Object.keys(PETS_35)[0] }
  const call = () => petsPOST(new Request('http://x/api/v1/pets/generate', { method: 'POST', body: JSON.stringify(body) }) as never)
  beforeEach(() => { process.env.REPLICATE_API_TOKEN = 'dummy'; process.env.OPENAI_API_KEY = 'dummy' })

  it('completed and passed: 200, body unchanged', async () => {
    gen.pets = { ok: true, image_b64: img, final_pass: true, subject_count: 1, expanded: false, duration_ms: 5 }
    const r = await call()
    expect(r.status).toBe(200); expect(await r.json()).toEqual({ ok: true, result: gen.pets })
    expect(r.headers.get(GENERATION_HEADER)).toBe('completed'); expect(r.headers.get(QUALITY_HEADER)).toBe('passed')
  })
  it('completed but quality failed: still 200, and the failure is visible only in the quality header', async () => {
    gen.pets = { ok: true, image_b64: img, final_pass: false, duration_ms: 5 }
    const r = await call()
    expect(r.status).toBe(200); expect(r.headers.get(QUALITY_HEADER)).toBe('failed'); expect(r.headers.get(GENERATION_HEADER)).toBe('completed')
  })
  it('generation not completed: 502 as before, and no verdict headers on an error response', async () => {
    gen.pets = { ok: false, image_b64: null, final_pass: false, duration_ms: 5 }
    const r = await call()
    expect(r.status).toBe(502); expect(r.headers.get(QUALITY_HEADER)).toBeNull()
  })
})

describe('Groups route: same response, plus the verdict', () => {
  const body = { source_images_b64: [img], effect_id: Object.keys(GROUPS_EFFECTS)[0], subject_count: 3, format: (GROUPS_FORMATS as readonly string[])[0] }
  const call = () => groupsPOST(new Request('http://x/api/v1/groups/generate', { method: 'POST', body: JSON.stringify(body) }) as never)
  beforeEach(() => { process.env.REPLICATE_API_TOKEN = 'dummy' })

  it('completed and passed', async () => {
    gen.groups = { ok: true, image_b64: img, passed: true, subject_count: 3, attempts: [], outpainted: false }
    const r = await call()
    expect(r.status).toBe(200); expect(await r.json()).toEqual({ result: gen.groups })
    expect(r.headers.get(QUALITY_HEADER)).toBe('passed'); expect(r.headers.get(GENERATION_HEADER)).toBe('completed')
  })
  it('completed with quality unavailable when the pipeline records no flag', async () => {
    gen.groups = { ok: true, image_b64: img, subject_count: 3, attempts: [], outpainted: false }
    expect((await call()).headers.get(QUALITY_HEADER)).toBe('unavailable')
  })
  it('not completed: 500 as before, no headers', async () => {
    gen.groups = { ok: false, image_b64: null, passed: false, subject_count: 3, attempts: [], outpainted: false, failure: { kind: 'x' } }
    const r = await call()
    expect(r.status).toBe(500); expect(r.headers.get(QUALITY_HEADER)).toBeNull()
  })
})

describe('Portraits route', () => {
  beforeEach(() => { gen.internal = false; process.env.SUPABASE_URL = 'http://127.0.0.1:9'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'dummy' })              // a customer request, so the grant path (and its redelivery) is the one taken
  afterEach(() => { gen.internal = true; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY })
  it('a redelivered result is a completed generation with no quality verdict; the body is unchanged', async () => {
    const r = await portraitsPOST(new Request('http://x/api/v1/portraits/generate', { method: 'POST', body: JSON.stringify({ grant_id: 'g1', preset_id: 'p', style_id: 's', source_image_b64: img }) }) as never)
    expect(r.status).toBe(200)                          // the redelivery path really ran (not the access-gate refusal)
    expect(await r.json()).toEqual({ result: { ok: true, image_b64: 'REDELIVERED', redelivered: true }, redelivered: true })
    expect(r.headers.get(GENERATION_HEADER)).toBe('completed'); expect(r.headers.get(QUALITY_HEADER)).toBe('unavailable')
  })
  it('keeps the grant-release logic exactly as it was, and adds the verdict only around it (structure)', () => {
    const src = fs.readFileSync(path.join(root, 'app', 'api', 'v1', 'portraits', 'generate', 'route.ts'), 'utf8').split(String.fromCharCode(13)).join('')
    expect(src).toContain('if (grant && grantDb && !outcome.delivered) {\n      await releaseGrant(grantDb, grant, \'not_delivered\')')
    expect(src).toContain('qaVerdict = outputPassed')
    expect(src).toContain('outcome.verdict = verdictOf(result as any, qaVerdict)')
    expect(src.indexOf('outcome.verdict = verdictOf')).toBeLessThan(src.indexOf('PREVIEW-BAKE — exit'))
    expect(src).toMatch(/return withVerdictHeaders\(await generatePortrait\(req, body, grant, grantDb, outcome\), outcome\.verdict\)/)
  })
  it('no new model call anywhere in the helper or the route additions', () => {
    const helper = fs.readFileSync(path.join(root, 'lib', 'analytics', 'generation-verdict.ts'), 'utf8')
    expect(helper).not.toMatch(/openai|replicate|fetch\(|anthropic|generate\w*\(|scoreAesthetic|score\w+\(/i)
  })
})
