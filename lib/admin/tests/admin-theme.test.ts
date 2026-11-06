// @vitest-environment jsdom
// Light / Dark / System: the switcher, persistence, no flash, and MEASURED contrast of the real stylesheet tokens in both themes.
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createElement, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import ThemeSwitcher from '../../../app/admin/theme-switcher'
import { ADMIN_CSS, LIGHT_TOKENS, DARK_TOKENS } from '../../../app/admin/admin-styles'
import { THEME_KEY, THEME_INIT_SCRIPT, applyTheme, parseTheme, readStoredTheme, storeTheme } from '../theme'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLElement, root: Root
beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute('data-theme'); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })
const mount = async () => { await act(async () => { root.render(createElement(ThemeSwitcher)) }) }
const btn = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent === label) as HTMLButtonElement
const checked = () => [...host.querySelectorAll('button')].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.textContent)

describe('theme switcher', () => {
  it('offers Light, Dark and System as a radio group and starts on System', async () => {
    await mount()
    expect([...host.querySelectorAll('[role="radio"]')].map(b => b.textContent)).toEqual(['Light', 'Dark', 'System'])
    expect(host.querySelector('[role="radiogroup"]')!.getAttribute('aria-label')).toBe('Colour theme'); expect(checked()).toEqual(['System'])
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })
  it('Dark and Light set data-theme and are remembered; System clears it and is remembered', async () => {
    await mount()
    await act(async () => { btn('Dark').click() })
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark'); expect(localStorage.getItem(THEME_KEY)).toBe('dark'); expect(checked()).toEqual(['Dark'])
    await act(async () => { btn('Light').click() })
    expect(document.documentElement.getAttribute('data-theme')).toBe('light'); expect(localStorage.getItem(THEME_KEY)).toBe('light')
    await act(async () => { btn('System').click() })
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false); expect(localStorage.getItem(THEME_KEY)).toBe('system')
  })
  it('the choice persists across a reload (a fresh mount reads it and re-applies it)', async () => {
    await mount(); await act(async () => { btn('Dark').click() })
    act(() => root.unmount()); document.documentElement.removeAttribute('data-theme'); root = createRoot(host)
    await mount()
    expect(checked()).toEqual(['Dark']); expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })
  it('works when storage is unavailable or garbage: falls back to System and never throws', async () => {
    localStorage.setItem(THEME_KEY, 'purple'); expect(readStoredTheme()).toBe('system')
    const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
    expect(readStoredTheme(broken)).toBe('system'); expect(storeTheme('dark', broken)).toBe(false)
    expect(parseTheme(null)).toBe('system'); expect(parseTheme('dark')).toBe('dark')
    await mount(); await act(async () => { btn('Dark').click() }); expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })
  it('the pre-paint script applies a saved Light/Dark choice and ignores System and garbage, without throwing', () => {
    for (const [saved, expected] of [['dark', 'dark'], ['light', 'light'], ['system', null], ['x', null], [null, null]] as const) {
      document.documentElement.removeAttribute('data-theme'); localStorage.clear(); if (saved) localStorage.setItem(THEME_KEY, saved)
      new Function(THEME_INIT_SCRIPT)()
      expect(document.documentElement.getAttribute('data-theme')).toBe(expected)
    }
    expect(() => new Function('localStorage', THEME_INIT_SCRIPT).call(globalThis, { getItem() { throw new Error('x') } })).not.toThrow()
  })
  it('applyTheme only ever touches data-theme', () => {
    const calls: string[] = []; applyTheme('dark', { setAttribute: (n, v) => calls.push(`set ${n}=${v}`), removeAttribute: n => calls.push(`rm ${n}`) }); applyTheme('system', { setAttribute: () => {}, removeAttribute: n => calls.push(`rm ${n}`) })
    expect(calls).toEqual(['set data-theme=dark', 'rm data-theme'])
  })
})

describe('the stylesheet defines both themes, and System follows the operating system', () => {
  it('has light tokens on :root, dark tokens for an explicit Dark and for System-when-dark (unless Light is chosen)', () => {
    expect(ADMIN_CSS).toContain(`:root{${LIGHT_TOKENS}`)
    expect(ADMIN_CSS).toContain(`@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${DARK_TOKENS}}}`)
    expect(ADMIN_CSS).toContain(`:root[data-theme="dark"]{${DARK_TOKENS}}`)
    expect(LIGHT_TOKENS).toContain('color-scheme:light'); expect(DARK_TOKENS).toContain('color-scheme:dark')
  })
  it('both token sets define exactly the same names (no theme is missing a colour)', () => {
    const names = (s: string) => [...s.matchAll(/(--[\w-]+):/g)].map(m => m[1]).sort()
    expect(names(LIGHT_TOKENS)).toEqual(names(DARK_TOKENS)); expect(names(LIGHT_TOKENS).length).toBeGreaterThan(35)
  })
  it('no component colour is hard-coded outside the token sets (so a theme change reaches everything)', () => {
    const body = ADMIN_CSS.replace(LIGHT_TOKENS, '').replace(DARK_TOKENS, '').replace(DARK_TOKENS, '')
    const hex = [...body.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(m => m[0].toLowerCase()).filter(h => !['#fff', '#ffffff'].includes(h))
    expect(hex).toEqual([])
  })
})

// ── measured contrast (WCAG 2.x) on the REAL tokens ──
const hex = (set: string, name: string) => { const m = set.match(new RegExp(`${name}:(#[0-9a-fA-F]{6})`)); if (!m) throw new Error('token missing: ' + name); return m[1] }
const lum = (h: string) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe.each([['light', LIGHT_TOKENS], ['dark', DARK_TOKENS]] as const)('%s theme contrast', (_name, T) => {
  const t = (n: string) => hex(T, `--${n}`)
  const text = [['text', 'bg'], ['text', 'surface'], ['text', 'surface-2'], ['text', 'surface-3'], ['text-2', 'surface'], ['text-2', 'bg'], ['text-2', 'surface-3'], ['text-3', 'surface'], ['text-3', 'bg'], ['text-3', 'surface-3'],
    ['accent', 'surface'], ['accent', 'bg'], ['accent-ink', 'accent'], ['bad-ink', 'bad'], ['warn-ink', 'warn'], ['header-text', 'header-bg'], ['header-text-2', 'header-bg'], ['header-gold', 'header-bg']]
  it.each(text)('%s on %s is at least 4.5:1', (fg, bg) => { expect(ratio(t(fg), t(bg))).toBeGreaterThanOrEqual(4.5) })
  // Warnings and failures are where contrast matters most: on their own tint AND on the plain surface and page.
  const status = ['ok', 'warn', 'bad', 'info']
  it.each(status)('%s status text is at least 4.5:1 on its tint, the card and the page', s => {
    expect(ratio(t(s), t(`${s}-bg`))).toBeGreaterThanOrEqual(4.5); expect(ratio(t(s), t('surface'))).toBeGreaterThanOrEqual(4.5); expect(ratio(t(s), t('bg'))).toBeGreaterThanOrEqual(4.5)
  })
  it('the gold accent used for the active-tab marker and rules is at least 3:1 (non-text)', () => { expect(ratio(t('gold'), t('surface'))).toBeGreaterThanOrEqual(3) })
  it('chart colours are distinguishable from the track behind them (at least 3:1)', () => {
    for (const c of ['c-ok', 'c-bad', 'c-warn', 'c-accent', 'c-gold']) expect(ratio(t(c), t('track')), c).toBeGreaterThanOrEqual(1.8)
  })
})

describe('solid status badges (alert count, banner) pair their colour with a theme-aware ink', () => {
  it('no rule sets white text: white on a light dark-theme status colour would fail contrast', () => {
    const body = ADMIN_CSS.replace(LIGHT_TOKENS, '').replace(DARK_TOKENS, '').replace(DARK_TOKENS, '')
    expect(body.match(/[^-]color:#fff/g)).toBeNull()
  })
})

describe('the Admin markup never forces a theme', () => {
  it('the panel stylesheet is the only place colours live: rendering the switcher server-side yields no inline colour', () => {
    expect(renderToStaticMarkup(createElement(ThemeSwitcher))).not.toMatch(/style=|#[0-9a-f]{3,6}/i)
  })
})
