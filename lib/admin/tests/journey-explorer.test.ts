// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createElement, act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import fs from 'node:fs'
import path from 'node:path'
import JourneyExplorer, { JourneyView } from '../../../app/admin/journey-explorer'
import type { JourneyTree, JourneyTable } from '../journey-types'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'journey-sql-output.json'), 'utf8')) as Record<string, any> & { tree: JourneyTree; table: JourneyTable }

/** A fake of /api/admin/journeys that answers from the real SQL output, chosen by the query it receives. */
const server = { calls: [] as URL[], status: 200, state: 'ok' as string, reject: false, tree: fx.tree as JourneyTree | null, table: null as JourneyTable | null }
function respond(url: string) {
  const u = new URL(url, 'http://x'); server.calls.push(u)
  const sp = u.searchParams, device = sp.get('device'), where = sp.get('where') ? JSON.parse(sp.get('where')!) : []
  const mobile = device === 'mobile'
  const table: JourneyTable = server.table ?? (where.length === 0 ? (mobile ? fx.table_mobile : fx.table) : where.length === 1 ? fx.table_sel_portraits : fx.table_sel_link)
  const tree = server.tree === fx.tree ? (mobile ? fx.tree_mobile : fx.tree) : server.tree
  const body = server.state === 'ok'
    ? { ok: true, state: 'ok', tree: sp.get('parts') === 'table' ? null : tree, table }
    : { ok: false, state: server.state, tree: null, table: null }
  return { ok: server.status < 400, status: server.status, json: async () => body }
}

let host: HTMLDivElement, root: Root
const tick = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve() }) }
async function mount(el: ReactElement = createElement(JourneyExplorer)) { await act(async () => { root.render(el) }); await tick(); await tick() }
const $ = (sel: string) => host.querySelector(sel) as HTMLElement | null
const $$ = (sel: string) => [...host.querySelectorAll(sel)] as HTMLElement[]
const text = () => host.textContent ?? ''
const click = async (el: Element | null) => { expect(el).not.toBeNull(); await act(async () => { el!.dispatchEvent(new MouseEvent('click', { bubbles: true })) }); await tick(); await tick() }
const buttonByText = (t: string | RegExp) => $$('button').find(b => (typeof t === 'string' ? b.textContent === t : t.test(b.textContent ?? '')))!
const node = (label: string) => $$('g.jx-node').find(g => g.getAttribute('aria-label')?.startsWith(label + ':'))!
const lastCall = () => server.calls[server.calls.length - 1]
const card = (label: string) => $$('.card').find(c => c.querySelector('h3')?.textContent?.startsWith(label))!

beforeEach(() => {
  server.calls.length = 0; server.status = 200; server.state = 'ok'; server.reject = false; server.tree = fx.tree; server.table = null
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { if (server.reject) throw new Error('offline'); return respond(url) }))
  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true })
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => { root.unmount() }); host.remove(); vi.unstubAllGlobals() })

describe('loading and the three counts', () => {
  it('fetches once with the default filters and shows visitors, sessions and page views as separate numbers', async () => {
    await mount()
    expect(server.calls).toHaveLength(1)
    expect(Object.fromEntries(lastCall().searchParams)).toEqual({ days: '7', device: 'all', series: 'all', source: 'all' })
    expect(card('Unique visitors').querySelector('.stat')!.textContent).toBe('5')
    expect(card('Sessions').querySelector('.stat')!.textContent).toBe('6')
    expect(card('Page views').querySelector('.stat')!.textContent).toBe('8')
    expect(text()).toContain('each browser counted once'); expect(text()).toContain('every page load, repeats included')
    expect(text()).toContain('Counts visitors who accepted analytics cookies only')
  })
  it('shows what is recorded and labels it so', async () => {
    await mount()
    expect(card('Unique visitors').textContent).toContain('Recorded')
  })
})

describe('the flow', () => {
  it('draws three steps by default and can expand to five, one at a time', async () => {
    await mount()
    const heads = () => $$('.jx-colhead').map(h => h.textContent)
    expect(heads()).toEqual(['Entry', 'Step 2', 'Step 3'])
    await click(buttonByText(/Show next step/)); expect(heads()).toEqual(['Entry', 'Step 2', 'Step 3', 'Step 4'])
    await click(buttonByText(/Show next step/)); expect(heads()).toEqual(['Entry', 'Step 2', 'Step 3', 'Step 4', 'Step 5'])
    expect((buttonByText(/Show next step/) as HTMLButtonElement).disabled).toBe(true)
    await click($('button[aria-label="Show fewer steps"]')); expect(heads()).toHaveLength(4)
    expect(text()).toContain('4 steps shown')
    expect(server.calls).toHaveLength(1)                              // changing how many steps are SHOWN never refetches
  })
  it('puts visitor counts and percentages on every step, and says who left', async () => {
    await mount()
    const n = node('/portraits.html')
    expect(n.getAttribute('aria-label')).toBe('/portraits.html: 3 sessions, 50% of all, 0 left here')
    expect(n.textContent).toContain('3 visitors'); expect(n.textContent).toContain('page views')
    expect(node('/pets-foyer.html').getAttribute('aria-label')).toContain('1 left here')
    expect($$('path.jx-link').length).toBeGreaterThan(0)
  })
  it('encodes how busy a route is in line thickness and colour', async () => {
    await mount()
    const links = $$('path.jx-link').map(l => ({ w: parseFloat((l as unknown as SVGElement).style.strokeWidth), o: parseFloat((l as unknown as SVGElement).style.strokeOpacity) }))
    const widest = links.reduce((a, b) => (b.w > a.w ? b : a)), thinnest = links.reduce((a, b) => (b.w < a.w ? b : a))
    expect(widest.w).toBeGreaterThan(thinnest.w); expect(widest.o).toBeGreaterThan(thinnest.o)
  })
  it('has no stray content: nothing that looks like an email or an id is ever shown', async () => {
    await mount()
    expect(text()).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/)
    expect(text()).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
  })
})

describe('selecting a node or a route filters the table beneath', () => {
  it('a node: asks only for the table, shows the selection, and the table follows', async () => {
    await mount()
    await click(node('/portraits.html'))
    expect(server.calls).toHaveLength(2)
    expect(lastCall().searchParams.get('parts')).toBe('table')
    expect(JSON.parse(lastCall().searchParams.get('where')!)).toEqual([{ pos: 1, label: '/portraits.html' }])
    expect(text()).toContain('Selected: /portraits.html'); expect(text()).toContain('selected journey')
    expect(card('Sessions').querySelector('.stat')!.textContent).toBe('3')
    expect(card('Unique visitors').querySelector('.stat')!.textContent).toBe('3')
    expect($$('.jx-colhead')).toHaveLength(3)                         // the flow stays put: only the table changed
  })
  it('a route (link) selects both of its steps', async () => {
    await mount()
    const link = $$('path.jx-link').find(l => l.getAttribute('aria-label')?.startsWith('/portraits.html to Photo uploaded'))!
    await click(link)
    expect(JSON.parse(lastCall().searchParams.get('where')!)).toEqual([{ pos: 1, label: '/portraits.html' }, { pos: 2, label: 'Photo uploaded' }])
    expect(text()).toContain('Selected: /portraits.html → Photo uploaded')
  })
  it('clicking the same node again, or Clear, returns to everything', async () => {
    await mount()
    await click(node('/portraits.html')); await click(node('/portraits.html'))
    expect(lastCall().searchParams.get('where')).toBeNull(); expect(text()).not.toContain('Selected:')
    await click(node('/portraits.html')); await click(buttonByText('Clear'))
    expect(lastCall().searchParams.get('where')).toBeNull(); expect(card('Sessions').querySelector('.stat')!.textContent).toBe('6')
  })
  it('a row in "Most common journeys" selects that whole journey', async () => {
    await mount()
    const row = $$('tr.jx-click').find(r => r.textContent!.startsWith('/portraits.html → Photo uploaded → Generation started'))!
    await click(row)
    expect(JSON.parse(lastCall().searchParams.get('where')!).map((c: any) => c.label)).toEqual(['/portraits.html', 'Photo uploaded', 'Generation started', 'Generation failed'])
  })
  it('an entry row selects that entry page', async () => {
    await mount()
    await click($$('tr.jx-click').find(r => r.textContent!.startsWith('/pets-foyer.html'))!)
    expect(JSON.parse(lastCall().searchParams.get('where')!)).toEqual([{ pos: 1, label: '/pets-foyer.html' }])
  })
  it('the step-to-step table follows the selection: conversion to each next step and the drop-off', async () => {
    await mount()
    expect(text()).toContain('Where visitors enter')
    await click($$('tr.jx-click').find(r => r.textContent!.startsWith('/portraits.html → Photo uploaded'))!)
    // (the selected journey is a full path whose next steps come from the recorded path counts)
    expect(text()).toMatch(/After \/portraits\.html → Photo uploaded/)
    expect(text()).toContain('Left the site here')
    expect(text()).toContain('drop-off')
  })
})

describe('filters', () => {
  it('changing a filter refetches the tree AND the table, and clears any selection', async () => {
    await mount()
    await click(node('/portraits.html'))
    const sel = $$('select').find(s => s.closest('label')?.textContent?.startsWith('Device')) as HTMLSelectElement
    await act(async () => { sel.value = 'mobile'; sel.dispatchEvent(new Event('change', { bubbles: true })) }); await tick(); await tick()
    expect(lastCall().searchParams.get('device')).toBe('mobile'); expect(lastCall().searchParams.get('parts')).toBeNull()
    expect(lastCall().searchParams.get('where')).toBeNull(); expect(text()).not.toContain('Selected:')
    expect(card('Sessions').querySelector('.stat')!.textContent).toBe('2')
  })
  it('date range, Series and traffic source are sent, and sources come from the data', async () => {
    await mount()
    const sel = (label: string) => $$('select').find(s => s.closest('label')?.textContent?.startsWith(label)) as HTMLSelectElement
    const set = async (label: string, v: string) => { await act(async () => { sel(label).value = v; sel(label).dispatchEvent(new Event('change', { bubbles: true })) }); await tick(); await tick() }
    expect([...sel('Traffic source').options].map(o => o.value)).toEqual(['all', 'direct', 'facebook', 'google.com'])
    await set('Date range', '30'); await set('Series', 'pets'); await set('Traffic source', 'facebook')
    expect(Object.fromEntries(lastCall().searchParams)).toEqual({ days: '30', device: 'all', series: 'pets', source: 'facebook' })
  })
})

describe('the path list: the same journeys as an expandable tree', () => {
  it('shows entries first, expands to the next steps, and selects a path', async () => {
    await mount()
    await click(buttonByText('Path list'))
    expect($$('.jx-row').map(r => r.querySelector('.jx-pl')!.textContent)).toEqual(['/portraits.html', '/pets-foyer.html', '/groups.html'])
    await click($('button[aria-label="Expand /portraits.html"]'))
    expect($$('.jx-row').map(r => r.querySelector('.jx-pl')!.textContent)).toContain('Photo uploaded')
    const photo = $$('.jx-row').find(r => r.querySelector('.jx-pl')!.textContent === 'Photo uploaded')!
    expect(photo.textContent).toContain('50%'); expect(photo.textContent).toContain('100% of parent'); expect(photo.textContent).toContain('1 left here')
    await click(photo.querySelector('.jx-pl'))
    expect(JSON.parse(lastCall().searchParams.get('where')!)).toEqual([{ pos: 1, label: '/portraits.html' }, { pos: 2, label: 'Photo uploaded' }])
    expect($('.jx-row.sel')).not.toBeNull()
  })
  it('opens in the list view on a phone-width screen', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true })
    await mount()
    expect($('.jx-tree')).not.toBeNull(); expect($('svg.jx-svg')).toBeNull()
    await click(buttonByText('Flow')); expect($('svg.jx-svg')).not.toBeNull()
  })
  it('the flow scrolls sideways instead of squashing on a narrow screen', async () => {
    await mount()
    expect($('.jx-scroll')).not.toBeNull()
    expect(host.querySelector('style')!.textContent).toMatch(/\.jx-svg\{[^}]*min-width:680px/)
    expect(host.querySelector('style')!.textContent).toMatch(/\.jx td\.num,\.jx th\.num\{padding-left:18px/)   // adjacent number columns never run together ("1" + "33.3%" must not read 133.3%)
    expect(host.querySelector('style')!.textContent).toMatch(/@media\(max-width:520px\)\{\.jx-filters\{grid-template-columns:1fr\}/)
  })
})

describe('the behavioural table', () => {
  it('shows entries and sources, journeys, actions, effects, devices, returning and Gift Shop', async () => {
    await mount()
    const t = text()
    for (const h of ['Entry pages and sources', 'Most common journeys', 'What people did', 'Effects chosen', 'Mobile versus desktop', 'New versus returning', 'Gift Shop', 'Where they go next', 'Milestones reached']) expect(t).toContain(h)
    expect(t).toContain('facebook'); expect(t).toContain('google.com')
    const eff = $$('table').find(tb => tb.textContent!.includes('Watercolor') || tb.textContent!.includes('watercolor'))!
    expect(eff.textContent).toContain('oil')
    const dev = $$('table').find(tb => tb.textContent!.startsWith('DeviceVisitors'))!
    expect(dev.textContent).toContain('Mobile'); expect(dev.textContent).toContain('Desktop')
  })
  it('never shows 0 for something that was never recorded: it says "not recorded"', async () => {
    await mount()
    const printRow = $$('tr').find(r => r.textContent!.startsWith('Print checkout opened'))!
    expect(printRow.textContent).toContain('not recorded'); expect(printRow.textContent).not.toMatch(/\b0\b/)
    const record = $$('tr').find(r => r.textContent!.startsWith('Print checkout opened') && r.textContent!.includes('print_checkout_open'))!
    expect(record.textContent).toContain('Never recorded')
  })
  it('keeps Gift Shop server records apart: not filtered, no resumes invented', async () => {
    await mount()
    const g = $$('.panel').find(p => p.querySelector('h2')?.textContent === 'Gift Shop')!
    expect(g.textContent).toContain('Server records · not filtered')
    expect(g.textContent).toContain('Journeys started'); expect(g.textContent).toContain('Saved and waiting')
    const resumes = [...g.querySelectorAll('tr')].find(r => r.textContent!.startsWith('Resumes'))!
    expect(resumes.textContent).toContain('not recorded')
    expect(g.textContent).toContain('no analytics tracker')
  })
  it('says plainly where recording began inside the range (unavailable, not zero)', async () => {
    const now = Date.parse('2026-11-05T12:00:00Z')
    const first = { ...fx.table.coverage.first_seen, craft_start: { first: '2026-11-03T08:00:00Z', events: 12 } }
    const view = createElement(JourneyView, {
      filters: { days: 7, device: 'all', series: 'all', source: 'all' }, onFilter: () => {}, depth: 3, onDepth: () => {}, where: [], onWhere: () => {},
      tree: { ...fx.tree, coverage: { tracking_since: '2026-11-03T08:00:00Z', first_seen: {} } }, table: { ...fx.table, coverage: { first_seen: first } },
      state: 'ok', busy: false, view: 'flow', onView: () => {}, now,
    })
    await mount(view)
    expect(text()).toContain('Tracking began 2026-11-03'); expect(text()).toContain('unavailable, not zero')
    expect(text()).toContain('Recording began 2026-11-03: earlier days in this range are unavailable')
  })
})

describe('failure states never break the rest of the panel', () => {
  it('migration 065 not applied: a plain message', async () => {
    server.state = 'not_installed'; await mount()
    expect(text()).toContain('Not installed yet'); expect(text()).toContain('migration 065'); expect($('svg')).toBeNull()
  })
  it('Admin session ended (401): says so', async () => {
    server.status = 401; await mount()
    expect(text()).toContain('Your Admin session has ended')
  })
  it('server error, or a network failure: says so and shows no numbers', async () => {
    server.status = 500; await mount()
    expect(text()).toContain('could not be loaded'); expect($('.stat')).toBeNull()
    await act(async () => { root.unmount() }); root = createRoot(host)
    server.status = 200; server.reject = true; await mount()
    expect(text()).toContain('could not be loaded')
  })
  it('an empty period says so rather than drawing nothing', async () => {
    server.tree = { ...fx.tree, meta: { ...fx.tree.meta, sessions: 0, visitors: 0, page_views: 0 }, nodes: [], links: [], exits: [], paths: [] }
    server.table = { ...fx.table, totals: { ...fx.table.totals, sessions: 0, visitors: 0, page_views: 0, bounced: 0 }, entries: [], journeys: [], funnel: [], devices: [], returning: [], effects: [], actions: [] }
    await mount()
    expect(text()).toContain('No journeys recorded for these filters in this range')
  })
})

describe('what is on the page is text, never markup', () => {
  it('a hostile page path or step label is rendered inert', async () => {
    const evil = '<img src=x onerror=alert(1)>/<script>alert(1)</script>'
    const t = JSON.parse(JSON.stringify(fx.tree)) as JourneyTree
    t.nodes[0].label = evil; t.paths[0].steps[0] = evil
    server.tree = t
    await mount()
    expect(host.querySelector('script')).toBeNull(); expect(host.querySelector('img')).toBeNull()
    expect(text()).toContain('<script>')                                // shown literally, as text
  })
})

describe('the Marketing tab and the rest of the panel', () => {
  const root2 = path.resolve(__dirname, '../../..')
  it('the explorer is added to the Marketing tab and all seven tabs are still there', () => {
    const src = fs.readFileSync(path.join(root2, 'app', 'admin', 'panel.tsx'), 'utf8')
    expect(src).toMatch(/tab === 'marketing'\s*&&\s*<>.*<JourneyExplorer \/>.*<Marketing d=\{data\} \/>/)
    for (const t of ["'overview','Overview'", "'engine','Engine'", "'marketing','Marketing'", "'customers','Customers'", "'fulfilment','Fulfilment'", "'health','Health'", "'controls','Controls'"]) expect(src).toContain(t)
  })
  it('the client bundle never imports the database through the explorer', () => {
    const src = fs.readFileSync(path.join(root2, 'app', 'admin', 'journey-explorer.tsx'), 'utf8')
    expect(src).not.toMatch(/@\/lib\/supabase|panel-data|journey-data/)
  })
})
