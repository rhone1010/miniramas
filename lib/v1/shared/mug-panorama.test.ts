// The direct 21:9 mug generation (shared/mug-panorama.ts): the approved modifier verbatim, the mug-only bronze correction, and what each series' REAL generator sends to NB2.1 for a mug panorama:
// exactly ONE request, 21:9, 1K, the effect's own prompt first and the modifier last. Discovery and every other Gift generation stay byte-for-byte what they were. No model is called: fetch is a fake.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sharp from 'sharp'
import { MUG_PANORAMA_BRONZE, MUG_PANORAMA_MODIFIER, MUG_PANORAMA_REQUEST, mugPanoramaPrompt } from './mug-panorama'
import { buildEffectPrompt } from '../portraits/portraits-bodies'
import { GROUPS_EFFECTS, buildGroupsPrompt, groupsFormatAllowed } from '../groups/groups-effects'
import { generateBody, groupsMugFormat } from '../gift/real'
import { styleIdForPreset } from '@/lib/store/portraits-style-lookup'

const h = vi.hoisted(() => ({ detect: vi.fn(), score: vi.fn(), outpaint: vi.fn() }))
vi.mock('../groups/groups-refine', () => ({ detectFaceVisibility: h.detect, scorePerFigureFidelity: h.score }))
vi.mock('../shared/outpaint', () => ({ outpaintMargin: h.outpaint }))
vi.mock('@/lib/store/internal-fetch', () => ({ internalBaseUrl: () => 'http://self.test', internalHeaders: (x: Record<string, string>) => x }))
import { generateGroupsRender } from '../groups/groups-generator'
import { generatePortraitsRender } from '../portraits/portraits-generator'
import { generatePetsRender } from '../pets/pets-generator'

/** The text the owner approved, copied here so a change to the module shows up as a failure. */
const APPROVED = 'place the image centered in this 21:9 aspect ratio artwork. fill the background with matching textures without creating new subjects. make the background compatible but not distracting from the main artwork and subjects. make sure the artwork takes up 95% of the vertical height of the image. fill the entire image. do not panel with borders.'

describe('the modifier and the request', () => {
  it('is the approved text, exactly, and the request is 21:9 at 1K in one attempt', () => {
    expect(MUG_PANORAMA_MODIFIER).toBe(APPROVED)
    expect(MUG_PANORAMA_REQUEST).toEqual({ aspect: '21:9', resolution: '1K', maxAttempts: 1 })
  })
  it('the prompt is the effect prompt, a blank line, then the modifier: nothing reworded, nothing in between', () => {
    expect(mugPanoramaPrompt('portraits', 'oil_painting', 'EFFECT PROMPT')).toBe(`EFFECT PROMPT\n\n${APPROVED}`)
    expect(mugPanoramaPrompt('pets', 'oil_painting', 'EFFECT PROMPT')).toBe(`EFFECT PROMPT\n\n${APPROVED}`)
    expect(mugPanoramaPrompt('groups', 'oil_painting', 'EFFECT PROMPT')).toBe(`EFFECT PROMPT\n\n${APPROVED}`)
  })
})

describe('the mug-only bronze correction: no pedestal, plinth or base (Portraits and Groups); the standard effects are untouched', () => {
  const portraitsBronze = buildEffectPrompt('bronze'), groupsBronze = buildGroupsPrompt({ effectId: 'bronze' as never, subjectCount: 4, format: '3:2' })
  it('the sentences it replaces are really in the authoritative prompts (so it can never silently stop applying)', () => {
    expect(portraitsBronze).toContain(MUG_PANORAMA_BRONZE.portraits![0]); expect(groupsBronze).toContain(MUG_PANORAMA_BRONZE.groups![0])
  })
  it('Portraits bronze: the pedestal sentence is replaced; Groups bronze: the marble base clause is replaced; the rest of each prompt is identical', () => {
    const p = mugPanoramaPrompt('portraits', 'bronze', portraitsBronze), g = mugPanoramaPrompt('groups', 'bronze', groupsBronze)
    expect(p).not.toContain('granite pedestal'); expect(p).toContain('no pedestal, plinth, stone base or display platform'); expect(p.endsWith(APPROVED)).toBe(true)
    expect(g).not.toContain('marble base'); expect(g).toContain('no pedestal, plinth, marble or stone base, or display platform'); expect(g.endsWith(APPROVED)).toBe(true)
    expect(p.replace(MUG_PANORAMA_BRONZE.portraits![1], MUG_PANORAMA_BRONZE.portraits![0])).toBe(`${portraitsBronze}\n\n${APPROVED}`)
    expect(g.replace(MUG_PANORAMA_BRONZE.groups![1], MUG_PANORAMA_BRONZE.groups![0])).toBe(`${groupsBronze}\n\n${APPROVED}`)
  })
  it('Pets bronze is outside the correction (as approved) and no other effect is touched, even one that happens to contain the sentence', () => {
    expect(mugPanoramaPrompt('pets', 'bronze', 'on a granite pedestal')).toBe(`on a granite pedestal\n\n${APPROVED}`)
    expect(mugPanoramaPrompt('portraits', 'marble', MUG_PANORAMA_BRONZE.portraits![0])).toBe(`${MUG_PANORAMA_BRONZE.portraits![0]}\n\n${APPROVED}`)
  })
  it('fails (never ships a pedestal) if the authoritative bronze text ever changes so the sentence is not found', () => {
    expect(() => mugPanoramaPrompt('portraits', 'bronze', 'a reworded bronze prompt')).toThrow('mug_bronze_override_not_found')
    expect(() => mugPanoramaPrompt('groups', 'bronze', 'a reworded bronze prompt')).toThrow('mug_bronze_override_not_found')
  })
})

describe('the Gift request for a mug panorama', () => {
  const base = { sourceB64: 'PHOTO', effectId: 'oil_painting', aspect: '21:9', peopleCount: 5, exactAspect: true, mugPanorama: true } as const
  it('Portraits: 21:9 as the product ratio, flagged; Pets: 21:9, no outpaint, flagged; Groups: a framing the effect and head count allow, no outpaint, flagged', () => {
    expect(generateBody({ ...base, series: 'portraits' })).toMatchObject({ output_aspect_ratio: '21:9', product_composition: true, mug_panorama: true })
    expect(generateBody({ ...base, series: 'pets' })).toMatchObject({ aspect_ratio: '21:9', skip_outpaint: true, mug_panorama: true })
    const g = generateBody({ ...base, series: 'groups', effectId: 'action_figures' }) as Record<string, unknown>
    expect(g).toMatchObject({ skip_outpaint: true, mug_panorama: true, subject_count: 5 }); expect(g.format).not.toBe('21:9')
  })
  it('without the flag nothing about the request changes', () => {
    for (const series of ['portraits', 'pets', 'groups'] as const) expect(JSON.stringify(generateBody({ ...base, series, mugPanorama: undefined, aspect: '2:3' }))).not.toContain('mug_panorama')
  })
  it('the Groups framing is the first of the effect\'s own formats its head count allows', () => {
    const e = Object.values(GROUPS_EFFECTS).find(x => (x.formats ?? ['3:2']).includes('3:2'))!
    expect(groupsMugFormat(e.id, 12)).toBe(['3:2', '4:3', '16:9'].find(f => ((e.formats ?? ['3:2']) as readonly string[]).includes(f)))
    expect(groupsMugFormat('no_such_effect', 5)).toBe('3:2')
  })
  it('a photo of 1 to 3 people gets a framing the Groups engine accepts, for EVERY effect (it refused 3:2 and the mug failed: format_not_allowed)', () => {
    for (const e of Object.values(GROUPS_EFFECTS)) for (const n of [1, 2, 3]) {
      const f = groupsMugFormat(e.id, n)
      expect(groupsFormatAllowed(n, f as never), `${e.id} x${n} -> ${f}`).toBe(true)
      expect(f).toBe('1:1')
    }
  })
  it('every effect and every head count from 1 to 12 yields an accepted framing; larger groups keep the effect\'s own first allowed format', () => {
    for (const e of Object.values(GROUPS_EFFECTS)) for (let n = 1; n <= 12; n++) expect(groupsFormatAllowed(n, groupsMugFormat(e.id, n) as never), `${e.id} x${n}`).toBe(true)
    expect(groupsMugFormat('marionettes', 4)).toBe('3:2'); expect(groupsMugFormat('designer_vinyl', 10)).toBe('3:2')
  })
  it('with no head count the first format is kept (unchanged)', () => {
    expect(groupsMugFormat('marionettes', null)).toBe('3:2')
  })
  it('the mug request for a 3-person photo (the failing case) names 1:1, still flagged and unoutpainted', () => {
    const g = generateBody({ series: 'groups', sourceB64: 'PHOTO', effectId: 'marionettes', aspect: '21:9', peopleCount: 3, exactAspect: true, mugPanorama: true }) as Record<string, unknown>
    expect(g).toMatchObject({ format: '1:1', subject_count: 3, skip_outpaint: true, mug_panorama: true })
  })
})

let jpeg: Buffer
beforeEach(async () => {
  vi.resetAllMocks()
  jpeg = await sharp({ create: { width: 210, height: 90, channels: 3, background: '#789' } }).jpeg().toBuffer()
  h.detect.mockResolvedValue({ face_visible: true, subject_count_estimate: 5, faces: [{ age_class: 'adult', age_confidence: 10 }] })
  h.score.mockResolvedValue([1, 2, 3, 4, 5].map(i => ({ figure_index: i, score: 1, reason: 'bad' })))          // every likeness check would fail
  h.outpaint.mockResolvedValue({ outpainted: true, image: jpeg })
})
afterEach(() => vi.unstubAllGlobals())
const http = () => {
  const f = vi.fn().mockImplementation(async (url: string) => String(url).includes('predictions') ? new Response(JSON.stringify({ status: 'succeeded', output: 'https://fixture.invalid/i' })) : new Response(new Uint8Array(jpeg)))
  vi.stubGlobal('fetch', f); return f
}
const nb = (f: ReturnType<typeof http>) => f.mock.calls.filter(c => String(c[0]).includes('predictions')).map(c => JSON.parse(c[1].body).input)

describe('the real generators: ONE NB2.1 request at 21:9 and 1K, the effect prompt first, the modifier last', () => {
  it('Portraits', async () => {
    const f = http()
    const r: any = await generatePortraitsRender({ replicateApiToken: 'x', request: { source_image_b64: 'PHOTO', style_id: styleIdForPreset('bronze'), preset_id: 'bronze', framing: 'bust', scale: 'close_up', aspect_ratio: '1:1', output_aspect_ratio: '21:9', product_composition: true, mug_panorama: true } as any })
    const sent = nb(f); expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ aspect_ratio: '21:9', resolution: '1K' }); expect(sent[0].prompt.endsWith(`\n\n${APPROVED}`)).toBe(true); expect(sent[0].prompt).not.toContain('granite pedestal')
    expect(sent[0].prompt.startsWith(mugPanoramaPrompt('portraits', 'bronze', buildEffectPrompt('bronze')).split('\n\n')[0].slice(0, 200))).toBe(true)
    expect(r.error ?? r.fatal_error ?? null).toBeNull()
  })
  it('Pets', async () => {
    const f = http()
    await generatePetsRender({ replicateApiToken: 'x', request: { source_image_b64: 'PHOTO', style_id: 'realistic', preset_id: 'oil_painting', action_id: 'as_photographed', scale: 'close_up', skip_outpaint: true, mug_panorama: true } as any })
    const sent = nb(f); expect(sent).toHaveLength(1); expect(sent[0]).toMatchObject({ aspect_ratio: '21:9', resolution: '1K' }); expect(sent[0].prompt.endsWith(`\n\n${APPROVED}`)).toBe(true)
  })
  it('Groups: still ONE request when every likeness check would fail (the mug never regenerates), 21:9 whatever framing was named, bronze corrected', async () => {
    const f = http()
    const r: any = await generateGroupsRender({ request: { source_images_b64: ['PHOTO'], effect_id: 'bronze', subject_count: 5, format: '3:2', skip_outpaint: true, mug_panorama: true } as any, replicateApiToken: 'x', openaiApiKey: 'x' })
    const sent = nb(f); expect(sent).toHaveLength(1); expect(sent[0]).toMatchObject({ aspect_ratio: '21:9', resolution: '1K' })
    expect(sent[0].prompt.endsWith(`\n\n${APPROVED}`)).toBe(true); expect(sent[0].prompt).not.toContain('marble base'); expect(r.error_code ?? null).toBeNull()
    expect(h.outpaint).not.toHaveBeenCalled()
  })
  it('without the flag: the old request, no resolution key and no modifier (Discovery and every other generation unchanged)', async () => {
    const f = http()
    await generateGroupsRender({ request: { source_images_b64: ['PHOTO'], effect_id: 'bronze', subject_count: 5, format: '3:2', skip_outpaint: true } as any, replicateApiToken: 'x', openaiApiKey: 'x' })
    await generatePetsRender({ replicateApiToken: 'x', request: { source_image_b64: 'PHOTO', style_id: 'realistic', preset_id: 'oil_painting', action_id: 'as_photographed', scale: 'close_up', skip_outpaint: true } as any })
    const sent = nb(f); expect(sent.length).toBeGreaterThanOrEqual(2)
    for (const s of sent) { expect(s.resolution).toBeUndefined(); expect(s.prompt).not.toContain(APPROVED); expect(s.aspect_ratio).not.toBe('21:9') }
  })
})
