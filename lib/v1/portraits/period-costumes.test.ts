// The seven period costumes added 2026-11-11: explicit man/woman pairs (union_soldier / southern_belle, not `<id>_woman`).
// The registry, the prompts, the server resolver, the browser registry, Discovery, the Gift Wizard and the preview plates must all agree. Nothing here calls a model.

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import vm from 'node:vm'
import sharp from 'sharp'
import { EFFECTS, byId, isOfferable, womanVariantOf, tileOfVariant, isVariantId } from './effect-registry'
import { hasBody, getBody, buildEffectPrompt } from './portraits-bodies'
import { PRESET_LABELS, STYLE_MATERIALS, resolvePresetForSubject, PERIOD_WOMAN_VARIANT } from './portraits-shared'
import { resolveVariantEffectId, getPortraitsCatalogMap } from '../../store/discovery-catalog'
import { liveEffectIds } from '../gift/effects'

const PAIRS: Array<[string, string]> = [
  ['fabulous_fifties_man', 'fabulous_fifties_woman'], ['disco_king', 'disco_queen'], ['union_soldier', 'southern_belle'], ['egyptian_pharaoh', 'egyptian_queen'],
  ['roman_general', 'roman_empress'], ['viking_warrior', 'viking_shieldmaiden'], ['wwii_soldier', 'rosie_the_riveter'],
]
const TILES = PAIRS.map(p => p[0]), WOMEN = PAIRS.map(p => p[1])
const browser = () => { const c: any = { window: {} }; vm.runInNewContext(fs.readFileSync('public/effect-registry.js', 'utf8'), c); return c.window.EFFECT_REGISTRY }

describe('registry pairs', () => {
  it('each tile names its woman side, which names the tile back, all in Another Age and live', () => {
    for (const [m, w] of PAIRS) {
      expect(byId(m)).toMatchObject({ category: 'another_age', mode: 'costume', womanVariant: w }); expect(byId(w)).toMatchObject({ category: 'another_age', variantOf: m })
      expect(isOfferable(byId(m)!)).toBe(true); expect(isOfferable(byId(w)!)).toBe(true)
      expect(womanVariantOf(m)).toBe(w); expect(tileOfVariant(w)).toBe(m); expect(isVariantId(w)).toBe(true); expect(isVariantId(m)).toBe(false)
    }
  })
  it('the older _woman twins resolve exactly as before', () => {
    expect(womanVariantOf('victorian')).toBe('victorian_woman'); expect(tileOfVariant('victorian_woman')).toBe('victorian'); expect(isVariantId('victorian_woman')).toBe(true)
    expect(womanVariantOf('bronze')).toBeUndefined(); expect(isVariantId('bronze')).toBe(false)
  })
  it('no duplicate ids, and every pair points both ways', () => {
    const ids = EFFECTS.map(e => e.id); expect(new Set(ids).size).toBe(ids.length)
    for (const e of EFFECTS) { if (e.womanVariant) expect(byId(e.womanVariant)?.variantOf).toBe(e.id); if (e.variantOf) expect(byId(e.variantOf)?.womanVariant).toBe(e.id) }
  })
})

describe('prompts and the generate route', () => {
  it('every one of the 14 has a prompt body, a label and a place in the realistic style list', () => {
    for (const id of [...TILES, ...WOMEN]) {
      expect(hasBody(id), id).toBe(true); const b = getBody(id); expect(b.body.length, id).toBeGreaterThan(1500); expect(b.avoid, id).toBeNull()
      expect(buildEffectPrompt(id)).toBe(b.body)
      expect(PRESET_LABELS[id as keyof typeof PRESET_LABELS], id).toBe(byId(id)!.label); expect(STYLE_MATERIALS.realistic).toContain(id as any)
    }
  })
  it('men are written as "his", women as "her", and none touches the standing likeness rules', () => {
    for (const id of TILES) expect(getBody(id).body).toContain('preserving his facial likeness precisely')
    for (const id of WOMEN) expect(getBody(id).body).toContain('preserving her facial likeness precisely')
    for (const id of [...TILES, ...WOMEN]) expect(getBody(id).body).toContain("Preserve the subject's face, age, proportions and natural asymmetry.")
  })
  it('a woman asking for a tile is rendered as its woman side; a man or an unknown subject keeps the tile', () => {
    for (const [m, w] of PAIRS) {
      expect(resolvePresetForSubject(m as any, 'woman')).toBe(w); expect(resolvePresetForSubject(w as any, 'woman')).toBe(w)
      expect(resolvePresetForSubject(m as any, 'man')).toBe(m); expect(resolvePresetForSubject(m as any, undefined)).toBe(m)
    }
    expect(PERIOD_WOMAN_VARIANT).toEqual(Object.fromEntries(PAIRS))
  })
  it('the older costumes and the material effects resolve exactly as before', () => {
    expect(resolvePresetForSubject('victorian', 'woman')).toBe('victorian_woman'); expect(resolvePresetForSubject('samurai', 'woman')).toBe('samurai_woman')
    expect(resolvePresetForSubject('bronze', 'woman')).toBe('bronze'); expect(resolvePresetForSubject('victorian', 'man')).toBe('victorian')
  })
})

describe('what the browser, Discovery and the Gift Wizard read', () => {
  it('the emitted browser registry carries the pairs: woman rows are variants, tiles are not, and variantFor picks the woman side', () => {
    const r = browser()
    expect(r.effects.map((e: any) => [e.id, e.category, e.label, e.body])).toEqual(EFFECTS.map(e => [e.id, e.category, e.label, e.body]))
    for (const [m, w] of PAIRS) {
      expect(r.isVariant(w)).toBe(true); expect(r.isVariant(m)).toBe(false)
      expect(r.variantFor(m, 'woman').id).toBe(w); expect(r.variantFor(m, 'man').id).toBe(m); expect(r.variantFor(w, 'man').id).toBe(w)
    }
    const tiles = r.offerableTilesBySilo('another_age').map((e: any) => e.id)
    for (const id of TILES) expect(tiles).toContain(id); for (const id of WOMEN) expect(tiles).not.toContain(id)
    expect(tiles.length).toBe(14); expect(r.variantFor('victorian', 'woman').id).toBe('victorian_woman')
  })
  it('the Gift Wizard lists the seven tiles once each and never a woman side', () => {
    const live = liveEffectIds('portraits')
    for (const id of TILES) expect(live.filter(x => x === id)).toHaveLength(1); for (const id of WOMEN) expect(live).not.toContain(id)
    expect(live).not.toContain('victorian_woman')
  })
  it('the server catalog and Curator list the seven tiles in Another Age and resolve variants to the woman side', () => {
    const map = getPortraitsCatalogMap(); const age = map.filter(m => m.siloId === 'another_age').map(m => m.effectId)
    expect(age).toEqual(['elizabethan', 'renaissance', 'deco_twenties', 'victorian', 'samurai', 'wild_west', 'persian_court', ...TILES])
    expect(new Set(map.map(m => m.effectId)).size).toBe(map.length)
    for (const [m, w] of PAIRS) { expect(resolveVariantEffectId(m, 'female')).toBe(w); expect(resolveVariantEffectId(m, 'male')).toBe(m) }
    expect(resolveVariantEffectId('victorian', 'female')).toBe('victorian_woman'); expect(resolveVariantEffectId('bronze', null)).toBe('bronze')
  })
  it('Discovery and the Portraits workshop accept the 14 and preview the seven tiles', () => {
    const work = fs.readFileSync('public/portraits.html', 'utf8')
    for (const id of [...TILES, ...WOMEN]) expect(work, id).toContain(`'${id}'`)
    for (const id of TILES) expect(work).toContain(`"${id}": ["man.jpg", "woman.jpg", ""]`)
    for (const f of ['public/discovery-consolidated-draft.html', 'public/discovery-consolidated-draft.next.html']) {
      const t = fs.readFileSync(f, 'utf8'); expect(t).toContain('reg.isVariant ? reg.isVariant(e.id)'); expect(t).toContain('ef.womanVariant && reg.byId(ef.womanVariant)')
    }
  })
})

describe('preview plates', () => {
  it('the Portraits manifest maps each tile to a man and a woman plate, square, 400px and @2x 900px', async () => {
    const m = JSON.parse(fs.readFileSync('public/previews/effects-manifest.json', 'utf8'))
    for (const id of TILES) {
      expect(m.effects[id], id).toMatchObject({ man: 'man.jpg', woman: 'woman.jpg', all: ['man.jpg', 'woman.jpg', 'man@2x.jpg', 'woman@2x.jpg'] })
      for (const who of ['man', 'woman']) {
        const a = await sharp(`public/previews/effects/${id}/${who}.jpg`).metadata(), b = await sharp(`public/previews/effects/${id}/${who}@2x.jpg`).metadata()
        expect([a.format, a.width, a.height]).toEqual(['jpeg', 400, 400]); expect([b.format, b.width, b.height]).toEqual(['jpeg', 900, 900])
      }
    }
    for (const id of WOMEN) expect(m.effects[id]).toBeUndefined()              // a woman side has no folder of its own: it reads its tile's
  })
  it('the Gift Wizard library has the same seven at its 1024 square size, and its index lists them', async () => {
    const idx = JSON.parse(fs.readFileSync('public/gift-wizard/effect-previews/index.next.json', 'utf8')).portraits.effects
    for (const id of TILES) {
      expect(idx[id]).toMatchObject({ man: 'man.jpg', woman: 'woman.jpg', neutral: null })
      for (const who of ['man', 'woman']) { const a = await sharp(`public/gift-wizard/effect-previews/portraits/${id}/${who}.jpg`).metadata(); expect([a.width, a.height]).toEqual([1024, 1024]) }
    }
  })
})
