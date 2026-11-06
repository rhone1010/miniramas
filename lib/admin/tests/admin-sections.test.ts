// Collapsible sections: what is remembered, and that a broken or blocked browser store can never break the page.
import { describe, it, expect, afterEach, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parsePrefs, isSectionOpen, readPrefs, storePrefs, SECTIONS_KEY } from '../sections'

afterEach(() => { vi.unstubAllGlobals() })

describe('parsePrefs accepts only a plain object of booleans', () => {
  it('keeps explicit choices', () => { expect(parsePrefs('{"a":true,"b":false}')).toEqual({ a: true, b: false }) })
  it.each([null, undefined, '', 'not json', '[]', '"x"', '42', 'null', '{"a":"yes","b":1,"c":null}'])('ignores %s', raw => {
    expect(parsePrefs(raw as string | null)).toEqual(raw === '{"a":"yes","b":1,"c":null}' ? {} : {})
  })
  it('drops entries that are not booleans but keeps the good ones', () => { expect(parsePrefs('{"a":true,"b":"no","c":false}')).toEqual({ a: true, c: false }) })
  it('refuses absurd keys and caps the size, so a hand-edited value cannot bloat the page', () => {
    expect(parsePrefs(JSON.stringify({ ['x'.repeat(81)]: true, ok: true }))).toEqual({ ok: true })
    const many = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => ['k' + i, true]))
    expect(Object.keys(parsePrefs(JSON.stringify(many))).length).toBeLessThanOrEqual(300)
  })
})

describe('a section follows its default until the operator chooses', () => {
  it('uses the default when there is no choice, and the choice when there is one (including an explicit false)', () => {
    expect(isSectionOpen({}, 'x', true)).toBe(true); expect(isSectionOpen({}, 'x', false)).toBe(false)
    expect(isSectionOpen({ x: false }, 'x', true)).toBe(false); expect(isSectionOpen({ x: true }, 'x', false)).toBe(true)
  })
})

describe('storage that is blocked or full never throws', () => {
  it('reads as empty and writes silently when localStorage throws', () => {
    vi.stubGlobal('window', { localStorage: { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } } })
    expect(readPrefs()).toEqual({}); expect(() => storePrefs({ a: true })).not.toThrow()
  })
  it('round-trips through a working store under the documented key', () => {
    const mem = new Map<string, string>()
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) } } })
    storePrefs({ 'overview.using': false }); expect(mem.has(SECTIONS_KEY)).toBe(true); expect(readPrefs()).toEqual({ 'overview.using': false })
    expect(SECTIONS_KEY).toBe('liten.admin.sections')
  })
})

describe('the sections in the panel', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../../app/admin/panel.tsx'), 'utf8')
  it('every section id is unique within the panel (a duplicate would make two sections toggle together)', () => {
    const ids = [...src.matchAll(/<Section\s+id="([\w.]+)"/g)].map(m => m[1])
    expect(ids.length).toBeGreaterThanOrEqual(20); expect(new Set(ids).size).toBe(ids.length)
  })
  it('every tab has at least one collapsible section', () => {
    for (const tab of ['overview', 'engine', 'marketing', 'customers', 'fulfilment', 'health', 'controls']) expect(src, tab).toMatch(new RegExp(`<Section\\s+id="${tab}\\.`))
  })
  it('detail and event tables start collapsed; the incident queue and the headline numbers start open', () => {
    for (const id of ['overview.detail', 'marketing.activity', 'marketing.journeys', 'marketing.details']) expect(src, id).toMatch(new RegExp(`id="${id}"[^>]*defaultOpen=\\{false\\}`))
    for (const id of ['overview.broken', 'overview.using', 'overview.dropoff']) expect(src, id).not.toMatch(new RegExp(`id="${id}"[^>]*defaultOpen=\\{false\\}`))
  })
  it('the collapsible content is kept mounted while closed, so a search or a loaded explorer keeps its state', () => {
    const c = fs.readFileSync(path.resolve(__dirname, '../../../app/admin/collapsible.tsx'), 'utf8')
    expect(c).toMatch(/hidden=\{!open\}/); expect(c).not.toMatch(/\{open\s*&&\s*children\}/)
  })
})
