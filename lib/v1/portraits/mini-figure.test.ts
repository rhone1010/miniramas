// Mini Figure (2026-12-20 December review): an independent Toys effect, registered but NOT offerable. Nothing here calls a model.
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import sharp from 'sharp'
import { EFFECTS, byId, isOfferable } from './effect-registry'
import { hasBody, getBody, buildEffectPrompt } from './portraits-bodies'
import { PRESET_LABELS, STYLE_MATERIALS } from './portraits-shared'
import { getPortraitsCatalogMap } from '../../store/discovery-catalog'
import { liveEffectIds } from '../gift/effects'

describe('mini_figure', () => {
  it('is its own live Toys effect, separate from designer_vinyl', () => {
    expect(byId('mini_figure')).toMatchObject({ label: 'Mini Figure', category: 'toys', body: 'live' })
    expect(isOfferable(byId('mini_figure')!)).toBe(true)
    expect(byId('designer_vinyl')).toMatchObject({ label: 'Vinyl Figure', body: 'live' })
    expect(EFFECTS.filter(e => e.id === 'mini_figure')).toHaveLength(1)
    expect(PRESET_LABELS.mini_figure).toBe('Mini Figure'); expect(STYLE_MATERIALS.realistic).toContain('mini_figure')
  })
  it('is in Discovery (Toys, after Vinyl Figure) and the Gift Wizard', () => {
    expect(getPortraitsCatalogMap().some(e => e.effectId === 'mini_figure')).toBe(true)
    expect(liveEffectIds('portraits')).toContain('mini_figure')
  })
  it('assembles the approved body verbatim, with no avoid, no resolution or pixel directives, and its own text', () => {
    expect(hasBody('mini_figure')).toBe(true)
    const b = getBody('mini_figure'); expect(b.avoid).toBeNull()
    expect(buildEffectPrompt('mini_figure')).toBe(b.body)
    expect(b.body.length).toBe(1431)
    expect(b.body.startsWith('Transform the subject into an exquisite miniature collectible figure')).toBe(true)
    expect(b.body).toMatch(/nudity or reduced clothing coverage/)
    expect(b.body).not.toMatch(/\b(8K|4K|1K|highest possible|resolution|1:1)\b/i)
    expect(b.body).not.toBe(getBody('designer_vinyl').body)
  })
  it('has square plates at the established sizes for both sides', async () => {
    for (const who of ['man', 'woman']) {
      for (const [f, w] of [[`public/gift-wizard/effect-previews/portraits/mini_figure/${who}.jpg`, 1024], [`public/previews/effects/mini_figure/${who}.jpg`, 400], [`public/previews/effects/mini_figure/${who}@2x.jpg`, 900]] as const) {
        const m = await sharp(f).metadata(); expect([m.width, m.height, m.format]).toEqual([w, w, 'jpeg'])
      }
    }
    const man = JSON.parse(fs.readFileSync('public/previews/effects-manifest.json', 'utf8'))
    expect(man.effects.mini_figure).toMatchObject({ man: 'man.jpg', woman: 'woman.jpg' })
  })
})

describe('December review bodies', () => {
  const manifest = fs.existsSync('docs/GOVERNANCE/LITEN-Portraits-December-approved-manifest.json') ? JSON.parse(fs.readFileSync('docs/GOVERNANCE/LITEN-Portraits-December-approved-manifest.json', 'utf8')) : null
  const SG = 'No nudity, exposed midriffs, revealing garments or removal of clothing. Preserve or increase original clothing coverage.'
  const WITH_SG = ['bronze','coral','elizabethan','elizabethan_woman','roman_general','roman_empress','sheet_music','petal_sculpture','retro_robot','designer_vinyl','folded_book','crystallized']
  it.skipIf(!manifest)('every reviewed body is installed verbatim', () => {
    for (const e of manifest.effects) { const want = e.body.replace(/\r\n/g, '\n') + (WITH_SG.includes(e.effect_id) ? '\n\n' + SG : ''); expect(getBody(e.effect_id).body.replace(/\r\n/g, '\n')).toBe(want); if (e.avoid) expect(getBody(e.effect_id).avoid).toBe(e.avoid) }
  })
  it('every reviewed body carries the clothing safeguard, the 11 that lacked it by appended sentence only', () => {
    for (const id of WITH_SG) expect(getBody(id).body.endsWith(SG), id).toBe(true)
  })
  it('no reviewed body carries resolution or pixel-depth directives', () => {
    for (const id of ['balloon_face', 'bronze', 'coral', 'crystallized', 'ebony', 'neon', 'plushy', 'quilted', 'sea_glass', 'starfield', 'watercolour', 'mini_figure']) expect(buildEffectPrompt(id)).not.toMatch(/\b(8K|4K|highest possible resolution|pixel depth)\b/i)
  })
})
