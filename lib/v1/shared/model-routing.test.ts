// Production model routing for Portraits, Groups and Pets. Nothing here calls Replicate: fetch is replaced, and the tests read the request the
// generators WOULD send (URL, headers, body) for each model.

import { describe, it, expect, vi, afterEach } from 'vitest'
import fs from 'node:fs'
import { MODEL_SPECS, NB3_THINKING_LEVEL, ModelRoutingError, buildReplicateRequest, buildRequestForModel, routeFor, routeCounts } from './model-routing'
import { PORTRAITS_ROUTES, GROUPS_ROUTES, PETS_ROUTES } from './model-routing-table'
import { EFFECTS } from '../portraits/effect-registry'
import { GROUPS_EFFECT_IDS } from '../groups/groups-effects'
import { PETS_35 } from '../pets/pets-catalog-35'
import { callNB2 as portraitsCall } from '../portraits/portraits-generator'
import { callNB2 as groupsCall } from '../groups/groups-generator'
import { callNB2 as petsCall } from '../pets/pets-generator'

const PETS_IDS = Object.keys(PETS_35)
const PORTRAIT_IDS = EFFECTS.map(e => e.id)

const P_NB3 = 50, P_NB21 = 35 // 31 confirmed + 4 retired (inert)
describe('the table', () => {
  it('has an explicit row for every Portraits registry effect, every Groups effect and every Pets catalog effect', () => {
    for (const id of PORTRAIT_IDS) expect(PORTRAITS_ROUTES[id], `portraits/${id}`).toBeTruthy()
    for (const id of GROUPS_EFFECT_IDS) expect(GROUPS_ROUTES[id], `groups/${id}`).toBeTruthy()
    for (const id of PETS_IDS) expect(PETS_ROUTES[id], `pets/${id}`).toBeTruthy()
    expect(Object.keys(PORTRAITS_ROUTES).sort()).toEqual([...PORTRAIT_IDS].sort())
    expect(Object.keys(GROUPS_ROUTES).sort()).toEqual([...GROUPS_EFFECT_IDS].sort())
    expect(Object.keys(PETS_ROUTES).sort()).toEqual([...PETS_IDS].sort())
  })
  it('pins the counts by model and status, so a change is a deliberate edit', () => {
    expect(routeCounts('portraits', PORTRAIT_IDS)).toEqual({ NB3: P_NB3, 'NB2.1': P_NB21, ambiguous: 0, retired: 4 })
    expect(routeCounts('groups', GROUPS_EFFECT_IDS)).toEqual({ NB3: 16, 'NB2.1': 32, ambiguous: 0, retired: 0 })
    expect(routeCounts('pets', PETS_IDS)).toEqual({ NB3: 36, 'NB2.1': 0, ambiguous: 0, retired: 0 })
  })
  it('every ambiguous row says why, and every row says where it came from', () => {
    for (const t of [PORTRAITS_ROUTES, GROUPS_ROUTES, PETS_ROUTES]) for (const [id, r] of Object.entries(t)) { expect(r.source.length, id).toBeGreaterThan(10); if (r.status === 'ambiguous') expect(r.model, id).toBe('NB2.1') }
  })
  it('agrees with the December Portraits manifest for every effect the manifest names (designer_vinyl resolved to NB2.1 by Rich, 2026-12-21)', () => {
    const man = JSON.parse(fs.readFileSync('docs/GOVERNANCE/LITEN-Portraits-December-approved-manifest.json', 'utf8'))
    for (const e of man.effects) {
      const r = PORTRAITS_ROUTES[e.effect_id]; expect(r, e.effect_id).toBeTruthy()
      expect(r.status, e.effect_id).toBe('confirmed'); expect(r.model, e.effect_id).toBe(e.model)
    }
    expect(PORTRAITS_ROUTES.clockwork.model).toBe('NB3'); expect(PORTRAITS_ROUTES.mini_figure.model).toBe('NB3')
  })
})

describe('the request each model gets', () => {
  const args = { prompt: 'P', imageInput: ['data:image/jpeg;base64,AAA', 'data:image/jpeg;base64,BBB'], aspectRatio: '1:1', resolution: '1K' }
  it('NB2.1: the same body the generators always sent, on the NB2.1 endpoint, with no thinking_level', () => {
    const r = buildRequestForModel('NB2.1', 'portraits', args)
    expect(r.url).toBe('https://api.replicate.com/v1/models/google/nano-banana-2.1/predictions')
    expect(r.body).toEqual({ input: { prompt: 'P', image_input: args.imageInput, aspect_ratio: '1:1', resolution: '1K', output_format: 'jpg' } })
    expect(Object.keys(r.body.input)).toEqual(['prompt', 'image_input', 'aspect_ratio', 'resolution', 'output_format'])
    expect(buildRequestForModel('NB2.1', 'groups', { ...args, resolution: undefined }).body.input).not.toHaveProperty('resolution')
  })
  it('NB3: google/nano-banana-3, same inputs, plus the thinking_level each series was approved with', () => {
    expect(NB3_THINKING_LEVEL).toEqual({ portraits: 'minimal', groups: null, pets: null })
    const p = buildRequestForModel('NB3', 'portraits', args)
    expect(p.url).toBe('https://api.replicate.com/v1/models/google/nano-banana-3/predictions')
    expect(p.body).toEqual({ input: { prompt: 'P', image_input: args.imageInput, aspect_ratio: '1:1', resolution: '1K', output_format: 'jpg', thinking_level: 'minimal' } })
    for (const s of ['groups', 'pets'] as const) { const r = buildRequestForModel('NB3', s, { ...args, aspectRatio: '3:2' }); expect(r.body.input).not.toHaveProperty('thinking_level'); expect(r.body.input.aspect_ratio).toBe('3:2') }
  })
  it('carries the aspect ratio, resolution and images through unchanged', () => {
    for (const m of ['NB2.1', 'NB3'] as const) { const r = buildRequestForModel(m, 'portraits', { ...args, aspectRatio: '21:9', resolution: '1K' }); expect(r.body.input).toMatchObject({ aspect_ratio: '21:9', resolution: '1K', image_input: args.imageInput, prompt: 'P' }) }
  })
  it('NB3 will not take the four strip ratios NB2.1 does: an error, never a quiet switch of model', () => {
    for (const a of ['1:4', '1:8', '4:1', '8:1']) { expect(MODEL_SPECS['NB2.1'].aspects).toContain(a); expect(() => buildRequestForModel('NB3', 'pets', { ...args, aspectRatio: a })).toThrow(ModelRoutingError) }
    expect(() => buildRequestForModel('NB3', 'pets', { ...args, resolution: '16K' })).toThrow(ModelRoutingError)
    expect(buildRequestForModel('NB2.1', 'pets', { ...args, aspectRatio: '1:4' }).model).toBe('NB2.1')
  })
  it('an unlisted row runs NB2.1 and says so; designer_vinyl no longer warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(buildReplicateRequest('portraits', 'designer_vinyl', args)).toMatchObject({ model: 'NB2.1', route: { status: 'confirmed' } })
    expect(buildReplicateRequest('pets', 'not_in_the_table', args).model).toBe('NB2.1'); expect(routeFor('pets', 'not_in_the_table').listed).toBe(false)
    expect(warn).toHaveBeenCalledTimes(1); expect(String(warn.mock.calls[0][0])).toContain('pets/not_in_the_table'); warn.mockRestore()
  })
  it('a confirmed row warns about nothing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(buildReplicateRequest('portraits', 'ebony', args).model).toBe('NB3'); expect(buildReplicateRequest('portraits', 'watercolour', args).model).toBe('NB2.1')
    expect(warn).not.toHaveBeenCalled(); warn.mockRestore()
  })
})

describe('what the generators really send (fetch replaced, no network)', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  function stubFetch() {
    const calls: Array<{ url: string; init: any }> = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      calls.push({ url, init })
      if (String(url).includes('/predictions')) return { ok: true, status: 201, json: async () => ({ status: 'succeeded', output: ['https://out.example/x.jpg'] }), text: async () => '' }
      return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }
    }))
    return calls
  }
  const common = { prompt: 'the approved body', aspectRatio: '1:1', resolution: '1K', replicateApiToken: 'tok_test' }
  const post = (c: Array<{ url: string; init: any }>) => { const p = c.find(x => x.url.includes('/predictions'))!; return { url: p.url, headers: p.init.headers, body: JSON.parse(p.init.body) } }

  it('portraits: NB3 effect (ebony) -> nano-banana-3 with thinking_level minimal; NB2.1 effect (watercolour) -> nano-banana-2.1', async () => {
    let c = stubFetch(); await portraitsCall({ ...common, sourceImageB64: 'SRC', additionalImagesB64: [], styleReferenceB64s: [], effectId: 'ebony' })
    let r = post(c); expect(r.url).toContain('google/nano-banana-3/predictions'); expect(r.body.input).toEqual({ prompt: 'the approved body', image_input: ['data:image/jpeg;base64,SRC'], aspect_ratio: '1:1', resolution: '1K', output_format: 'jpg', thinking_level: 'minimal' })
    expect(r.headers.Authorization).toBe('Token tok_test'); expect(r.headers.Prefer).toBe('wait=60')
    c = stubFetch(); await portraitsCall({ ...common, sourceImageB64: 'SRC', additionalImagesB64: ['EXTRA'], styleReferenceB64s: ['STYLE'], effectId: 'watercolour' })
    r = post(c); expect(r.url).toContain('google/nano-banana-2.1/predictions'); expect(r.body.input.image_input).toEqual(['data:image/jpeg;base64,SRC', 'data:image/jpeg;base64,EXTRA'])  // style refs are capped at MAX_STYLE_REFS (0 today): input handling is unchanged by routing; expect(r.body.input).not.toHaveProperty('thinking_level')
  })
  it('portraits: no effect id (the Foyer callers) is the unchanged NB2.1 request', async () => {
    const c = stubFetch(); await portraitsCall({ ...common, sourceImageB64: 'SRC', additionalImagesB64: [], styleReferenceB64s: [] })
    const r = post(c); expect(r.url).toContain('google/nano-banana-2.1/predictions'); expect(Object.keys(r.body.input)).toEqual(['prompt', 'image_input', 'aspect_ratio', 'resolution', 'output_format'])
  })
  it('groups: NB3 effect -> nano-banana-3 without thinking_level; NB2.1 effect -> nano-banana-2.1, both at 3:2', async () => {
    const nb3 = Object.keys(GROUPS_ROUTES).find(i => GROUPS_ROUTES[i].model === 'NB3')!, nb21 = Object.keys(GROUPS_ROUTES).find(i => GROUPS_ROUTES[i].status === 'confirmed' && GROUPS_ROUTES[i].model === 'NB2.1')!
    let c = stubFetch(); await groupsCall({ ...common, aspectRatio: '3:2', sourceImagesB64: ['G1'], effectId: nb3 })
    let r = post(c); expect(r.url).toContain('nano-banana-3'); expect(r.body.input).toEqual({ prompt: 'the approved body', image_input: ['data:image/jpeg;base64,G1'], aspect_ratio: '3:2', resolution: '1K', output_format: 'jpg' })
    c = stubFetch(); await groupsCall({ ...common, aspectRatio: '3:2', sourceImagesB64: ['G1'], effectId: nb21 }); r = post(c); expect(r.url).toContain('nano-banana-2.1')
  })
  it('pets: NB3 effect -> nano-banana-3 without thinking_level; NB2.1 effect -> nano-banana-2.1', async () => {
    const nb3 = Object.keys(PETS_ROUTES).find(i => PETS_ROUTES[i].model === 'NB3')!, nb21 = Object.keys(PETS_ROUTES).find(i => PETS_ROUTES[i].status === 'confirmed' && PETS_ROUTES[i].model === 'NB2.1')!
    let c = stubFetch(); await petsCall({ ...common, sourceImageB64: 'P', additionalImagesB64: [], styleReferenceB64: 'S', effectId: nb3 })
    let r = post(c); expect(r.url).toContain('nano-banana-3'); expect(r.body.input.image_input).toEqual(['data:image/jpeg;base64,P', 'data:image/jpeg;base64,S']); expect(r.body.input).not.toHaveProperty('thinking_level')
    c = stubFetch(); await petsCall({ ...common, sourceImageB64: 'P', additionalImagesB64: [], effectId: nb21 }); r = post(c); expect(r.url).toContain('nano-banana-2.1')
  })
  it('an NB3 effect asked for a ratio NB3 lacks fails before any request, and does not fall back to NB2.1', async () => {
    const nb3 = Object.keys(PETS_ROUTES).find(i => PETS_ROUTES[i].model === 'NB3')!
    const c = stubFetch(); await expect(petsCall({ ...common, aspectRatio: '4:1', sourceImageB64: 'P', additionalImagesB64: [], effectId: nb3 })).rejects.toThrow(/NB3 does not accept aspect_ratio 4:1/)
    expect(c).toHaveLength(0)
  })
  it('a provider error surfaces as the same error for both models (so the existing failure and refund handling applies to NB3 unchanged)', async () => {
    for (const effectId of ['ebony', 'watercolour']) {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 422, text: async () => 'bad input' })))
      await expect(portraitsCall({ ...common, sourceImageB64: 'S', additionalImagesB64: [], styleReferenceB64s: [], effectId })).rejects.toThrow('Replicate POST failed (422): bad input')
    }
  })
  it('a prediction that never finishes names the model that timed out', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 201, json: async () => ({ status: 'processing', urls: {} }), text: async () => '' })))
    const p = portraitsCall({ ...common, sourceImageB64: 'S', additionalImagesB64: [], styleReferenceB64s: [], effectId: 'ebony' }); const assertion = expect(p).rejects.toThrow('NB3 timed out')
    await vi.runAllTimersAsync(); await assertion; vi.useRealTimers()
  })
})

describe('the 2026-12-21 reconciliation', () => {
  // Groups: the model each effect actually ran on in the Dec 14 review (Round 2 final for six), checked against Replicate's own prediction records.
  const GROUPS_NB3 = ['clockwork', 'impasto_faces', 'impressionist', 'impressionist_faces', 'layered_paper', 'lichen_granite', 'ice', 'layered_paper_faces', 'nesting_dolls', 'origami', 'paper_puppets', 'plushy', 'quilted', 'retro_robot', 'sea_glass', 'sheet_music']
  it('Groups: 16 effects on NB3 as executed, everything else NB2.1, all confirmed', () => {
    expect(Object.entries(GROUPS_ROUTES).filter(([, r]) => r.model === 'NB3').map(([id]) => id).sort()).toEqual([...GROUPS_NB3].sort())
    for (const r of Object.values(GROUPS_ROUTES)) expect(r.status).toBe('confirmed')
    for (const id of ['art_nouveau', 'balloon', 'chocolate', 'colored_pencil', 'linocut', 'neon', 'silver', 'stained_glass', 'tin_windup', 'mosaic_faces', 'watercolor_faces']) expect(GROUPS_ROUTES[id].model, id).toBe('NB2.1')
  })
  it('Pets: every effect is NB3 by decision, and the request keeps the established Pets NB3 configuration (no thinking_level)', () => {
    for (const [id, r] of Object.entries(PETS_ROUTES)) { expect(r.model, id).toBe('NB3'); expect(r.status, id).toBe('confirmed') }
    const req = buildReplicateRequest('pets', PETS_IDS[0], { prompt: 'P', imageInput: ['data:x'], aspectRatio: '1:1', resolution: '1K' })
    expect(req.slug).toBe('google/nano-banana-3'); expect(req.body.input).toEqual({ prompt: 'P', image_input: ['data:x'], aspect_ratio: '1:1', resolution: '1K', output_format: 'jpg' })
  })
  it('Portraits: the recovered assignments', () => {
    expect(PORTRAITS_ROUTES.bronze).toMatchObject({ model: 'NB2.1', status: 'confirmed' })
    expect(PORTRAITS_ROUTES.egyptian_queen).toMatchObject({ model: 'NB3', status: 'confirmed' })
    expect(PORTRAITS_ROUTES.viking_shieldmaiden).toMatchObject({ model: 'NB3', status: 'confirmed' })
    for (const id of ['victorian_woman', 'fabulous_fifties_woman', 'disco_queen']) expect(PORTRAITS_ROUTES[id], id).toMatchObject({ model: 'NB2.1', status: 'confirmed' })
    for (const id of ['petrified_wood', 'cast_glass', 'driftwood_resin', 'beaded']) expect(PORTRAITS_ROUTES[id].status, id).toBe('retired')
    expect(Object.entries(PORTRAITS_ROUTES).filter(([, r]) => r.status === 'ambiguous').map(([id]) => id)).toEqual([])
    expect(PORTRAITS_ROUTES.designer_vinyl).toMatchObject({ model: 'NB2.1', status: 'confirmed' })
  })
  it('retired effects are not offerable, so their inert rows can never be reached by a customer', () => {
    for (const id of ['petrified_wood', 'cast_glass', 'driftwood_resin', 'beaded']) expect(EFFECTS.find(e => e.id === id)?.body, id).toBe('todo')
  })
})
