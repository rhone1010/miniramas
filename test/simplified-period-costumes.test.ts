import { it, expect } from 'vitest'
import fs from 'node:fs'
import vm from 'node:vm'
import { EFFECTS, isOfferable, womanVariantOf, tileOfVariant, isVariantId } from '../lib/v1/portraits/effect-registry'

function load(file: string) {
  const context: any = { window: {} }
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context)
  return context.window
}
const registry = load('public/effect-registry.js').EFFECT_REGISTRY
const worlds = load('public/simplified/world-assets.next.js').LitenWorldAssets
const newTiles = ['fabulous_fifties_man', 'disco_king', 'union_soldier', 'egyptian_pharaoh', 'roman_general', 'viking_warrior', 'wwii_soldier']

it('browser registry matches the authoritative 66 selectable Portraits tiles', () => {
  const ids = EFFECTS.filter(isOfferable).filter(e => !isVariantId(e.id)).map(e => e.id)
  expect(ids).toHaveLength(66)
  expect(registry.effects.filter((e: any) => e.body === 'live' && !registry.isVariant(e.id)).map((e: any) => e.id)).toEqual(ids)
})

it('Simplified Ages Past contains all 15 tiles, with no variant rows', () => {
  const ids = Object.entries(worlds.series.portraits.assignments).filter(([, world]) => world === 'ages-past').map(([id]) => id)
  expect(ids).toHaveLength(15)
  for (const id of ids) expect(isVariantId(id)).toBe(false)
  for (const id of newTiles) expect(ids).toContain(id)
  expect(ids).toContain('daguerreotype')
})

it('all seven explicit pairs agree with the existing exported helpers and preview manifest', () => {
  const previews = JSON.parse(fs.readFileSync('public/previews/effects-manifest.json', 'utf8'))
  for (const id of newTiles) {
    const woman = womanVariantOf(id)!
    expect(woman).toBeTruthy()
    expect(tileOfVariant(woman)).toBe(id)
    expect(isVariantId(woman)).toBe(true)
    expect(registry.tileOf(woman)).toBe(tileOfVariant(woman))
    expect(registry.variantFor(id, 'woman').id).toBe(woman)
    expect(registry.isVariant(woman)).toBe(isVariantId(woman))
    expect(worlds.series.portraits.assignments[woman]).toBeUndefined()
    for (const subject of ['man', 'woman']) {
      expect(fs.existsSync('public' + previews.base + id + '/' + previews.effects[id][subject])).toBe(true)
    }
  }
})

it('restored explicit variant IDs highlight their original tile without suffix assumptions', () => {
  for (const id of newTiles) {
    const context: any = { window: { LitenDiscoveryConfig: { mode: 'simplified' }, EFFECT_REGISTRY: registry }, SELECTED: [{ key: womanVariantOf(id) }] }
    vm.runInNewContext(fs.readFileSync('public/simplified/studio-bridge.next.js', 'utf8'), context)
    expect([...context.window.LitenDiscoveryBridge.selected()]).toEqual([id])
  }
})
