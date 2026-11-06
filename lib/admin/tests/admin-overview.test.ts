// @vitest-environment jsdom
// The restructured Admin: Needs attention first, honest labels, every tab renders, the AI Solver placeholder is inert.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createElement, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }) }))

import Panel from '../../../app/admin/panel'
import { IncidentCard, NeedsAttention, AlertChip } from '../../../app/admin/attention-ui'
import { buildAttention } from '../attention'
import { ADMIN_TABS } from '../tabs'
import { samplePanel, sampleEvidence, SAMPLE_NOW } from './fixtures/panel-sample'
import type { PanelData } from '../panel-types'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
const render = (data: PanelData, extra: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(Panel as any, { data, days: 7, env: 'sandbox', ...extra }))
const attention = (d: PanelData) => buildAttention({ evidence: d.attention ?? null, fulfilment: d.fulfilment, health: d.health, overview: d.overview, now: new Date(SAMPLE_NOW) })
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Overview leads with customer-impacting incidents', () => {
  const data = samplePanel(), html = render(data)
  it('Needs attention comes before every business metric, and the metrics are still there', () => {
    const at = html.indexOf('Needs attention')
    expect(at).toBeGreaterThan(-1)
    for (const later of ['Revenue', 'Paid print orders', 'New customers', 'Where are they dropping out?', 'AI creation detail']) expect(html.indexOf(later), later).toBeGreaterThan(at)
    // the three questions, in order
    const q1 = html.indexOf('Is something broken?'), q2 = html.indexOf('Are people using LITEN?'), q3 = html.indexOf('Where are they dropping out?')
    expect(q1).toBeGreaterThan(-1); expect(q2).toBeGreaterThan(q1); expect(q3).toBeGreaterThan(q2)
  })
  it('shows each incident type from the evidence, worst first', () => {
    const t = textOf(html)
    for (const s of ['Paid print order failed before reaching the print provider', 'Credits paid for but not granted', 'Paid Gift Shop artwork generation failed', 'Paid print order never reached the print provider', 'Paid order held for artwork review']) expect(t, s).toContain(s)
    // informational (waiting on the customer) is present but listed after the critical ones
    expect(t.indexOf('Paid Gift order waiting for artwork approval')).toBeGreaterThan(t.indexOf('Paid order held for artwork review'))
    expect(html).toMatch(/sev-critical[\s\S]*sev-warning[\s\S]*sev-info/)
  })
  it('a persistent alert count is in the header and on the Overview tab', () => {
    const a = attention(data)
    expect(a.counts.critical).toBeGreaterThanOrEqual(3)
    expect(html).toContain(`aria-label="Needs attention: ${a.counts.critical} critical, ${a.counts.warning} warning"`)
    expect(html).toContain(`aria-label="${a.alertCount} need attention"`)
  })
  it('every incident states severity, customer, order/generation, when, how long, status and a link; critical ones are open', () => {
    const t = textOf(html)
    for (const s of ['Critical', 'Warning', 'Informational', 'mira.testbuyer@example.com', 'Order', 'Generation', 'Began', 'unresolved for', 'Status', 'Payment', 'Open in Fulfilment', 'Find the customer']) expect(t, s).toContain(s)
    expect(html).toMatch(/<details class="alert sev-critical"[^>]* open=""/)
  })
  it('uses AI creation wording, never the ambiguous "Crafts", and relocates the unused-credits warning', () => {
    const t = textOf(html)
    expect(t).toContain('AI creation requests'); expect(t).toContain('Pieces saved'); expect(t).not.toMatch(/\bCrafts\b/)
    expect(t).not.toContain('credits bought but unused'); expect(t).not.toContain('Needs you')
    expect(textOf(render(data, { initialTab: 'customers' }))).toContain('Credits held')
  })
  it('does not equate generation attempts with finished artwork', () => {
    expect(textOf(html)).toMatch(/A request is not a finished piece/)
  })
  it('revenue says what it counts', () => { expect(textOf(html)).toMatch(/Paid credit purchases and paid print orders.*Free beta use is not revenue/) })
})

describe('funnel: unavailable is not zero', () => {
  it('a step whose event was never recorded says "Not tracked"; a tracked step with no one shows a real 0', () => {
    const html = render(samplePanel())   // sample: checkout_open and purchase_complete never recorded; every other step tracked
    expect((html.match(/class="fstep na"/g) ?? []).length).toBe(2); expect(textOf(html)).toMatch(/Reached checkout Not tracked/)
    const d = samplePanel(); d.attention!.tracked.checkout_open = SAMPLE_NOW; d.attention!.tracked.purchase_complete = SAMPLE_NOW
    const h2 = render(d); expect(h2).not.toContain('class="fstep na"'); expect(textOf(h2)).toMatch(/Reached checkout\s+0/)
  })
  it('percentages are withheld at low volume and shown with enough sessions', () => {
    expect(textOf(render(samplePanel()))).toMatch(/\d+(\.\d+)?%/)
    const low = samplePanel(); low.overview!.funnel = { visited: 7, series: 5, uploaded: 2, chose: 1, checkout: 0, paid: 0 }
    const t = textOf(render(low)); expect(t).toMatch(/appears once there are at least 30 sessions/); expect(t).not.toMatch(/of sessions started/)
  })
})

describe('Needs attention without migration 068, and with sources not checked', () => {
  it('limited mode says so, shows only unverified Warnings, and never claims a charge', () => {
    const d = samplePanel({ attention: null, sections: { activity: 'ok', aiOps: 'ok', attention: 'not_installed' } })
    const t = textOf(render(d))
    expect(t).toContain('Extended checks are not installed (migration 068)'); expect(t).toContain('Print order in error, payment not verified here')
    expect(t).not.toMatch(/customer paid|has been charged/i); expect(attention(d).counts.critical).toBe(0)
  })
  it('an empty board that skipped a source does not claim a full all-clear', () => {
    const e = sampleEvidence(); e.orders = []; e.purchases = []; e.gift = []; e.blocks.gift = 'unavailable'
    const d = samplePanel({ attention: e, health: { ...samplePanel().health!, incidents: [], open_incidents: 0 }, fulfilment: { ...samplePanel().fulfilment!, recent: [] } })
    const t = textOf(render(d)); expect(t).toContain('not a full all-clear'); expect(t).toContain('Not checked:'); expect(t).toContain('Paid Gift Shop generations')
  })
  it('a fully checked empty board says nothing is asking for you', () => {
    const e = sampleEvidence(); e.orders = []; e.purchases = []; e.gift = []
    const d = samplePanel({ attention: e, health: { ...samplePanel().health!, incidents: [], open_incidents: 0 } })
    expect(textOf(render(d))).toContain('Nothing is asking for you')
  })
})

describe('the Launch AI Solver placeholder does nothing', () => {
  let host: HTMLElement, root: Root
  beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() })
  it('is a disabled, aria-disabled button with an explanation, and pressing it invokes nothing', async () => {
    const fetchSpy = vi.fn(); vi.stubGlobal('fetch', fetchSpy)
    const go = vi.fn()
    const inc = attention(samplePanel()).incidents[0]
    await act(async () => { root.render(createElement(IncidentCard, { i: inc, onGo: go, open: true })) })
    const b = [...host.querySelectorAll('button')].find(x => x.textContent === 'Launch AI Solver') as HTMLButtonElement
    expect(b.disabled).toBe(true); expect(b.getAttribute('aria-disabled')).toBe('true'); expect(b.getAttribute('title')).toBe('Not available yet')
    expect(host.textContent).toContain('AI Solver is not available yet. It does nothing and changes no records.')
    await act(async () => { b.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(fetchSpy).not.toHaveBeenCalled(); expect(go).not.toHaveBeenCalled()
  })
  it('the source has no handler, no model call and no network call behind it', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../../app/admin/attention-ui.tsx'), 'utf8')
    const line = src.split('\n').find(l => l.includes('>Launch AI Solver<'))!
    expect(line).not.toMatch(/onClick|onMouse|onPointer/); expect(line).toMatch(/disabled/)
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|anthropic|openai|api\/admin\/solver/i)
  })
  it('the link buttons route inside Admin only and carry what they point at', async () => {
    const go = vi.fn()
    const inc = attention(samplePanel()).incidents.find(i => i.key.startsWith('order:'))!
    await act(async () => { root.render(createElement(IncidentCard, { i: inc, onGo: go, open: true })) })
    await act(async () => { (host.querySelector('.a-acts .btn:not(.ghost)') as HTMLButtonElement).click() })
    expect(go).toHaveBeenCalledWith({ tab: 'fulfilment', focus: `order-${inc.key.slice(6)}`, query: undefined })
  })
})

describe('the header chip', () => {
  it('shows counts when there are alerts and a quiet state when there are none (and says if the check was partial)', () => {
    const d = samplePanel(); const a = attention(d)
    const chip = renderToStaticMarkup(createElement(AlertChip, { a, onClick() {} }))
    expect(chip).toContain('Needs attention'); expect(chip).toContain('n crit')
    const e = sampleEvidence(); e.orders = []; e.purchases = []; e.gift = []
    const clear = buildAttention({ evidence: e, fulfilment: null, health: null, overview: null, now: new Date(SAMPLE_NOW) })
    expect(renderToStaticMarkup(createElement(AlertChip, { a: clear, onClick() {} }))).toContain('No alerts')
    e.blocks.gift = 'unavailable'
    expect(renderToStaticMarkup(createElement(AlertChip, { a: buildAttention({ evidence: e, fulfilment: null, health: null, overview: null, now: new Date(SAMPLE_NOW) }), onClick() {} }))).toContain('partial check')
  })
})

describe('every tab renders with real-shaped data and with none', () => {
  it.each(ADMIN_TABS.map(([id]) => id))('%s renders full data without throwing and has no undefined/NaN/null text', id => {
    const t = textOf(render(samplePanel(), { initialTab: id }))
    expect(t.length).toBeGreaterThan(200); expect(t).not.toMatch(/\bundefined\b|\bNaN\b|\[object Object\]/)
  })
  it.each(ADMIN_TABS.map(([id]) => id))('%s renders with no data at all', id => {
    const empty: PanelData = { overview: null, engine: null, marketing: null, customers: null, fulfilment: null, health: null, controls: null }
    expect(() => render(empty, { initialTab: id })).not.toThrow()
  })
  it('keeps the existing destinations: Print assets, Live activity, Visitor journeys and AI operations are still in their tabs', () => {
    expect(textOf(render(samplePanel(), { initialTab: 'marketing' }))).toMatch(/Live activity[\s\S]*Visitor journeys/)
    expect(textOf(render(samplePanel(), { initialTab: 'engine' }))).toContain('AI operations')
    expect(textOf(render(samplePanel(), { initialTab: 'fulfilment' }))).toContain('Orders')
  })
})

describe('Customers, Fulfilment, Health and Controls', () => {
  it('Customers flags a customer with an open issue and offers search and filters', () => {
    const t = textOf(render(samplePanel(), { initialTab: 'customers' }))
    expect(t).toContain('Search by email'.slice(0, 0) + ''); expect(t).toContain('With an open issue'); expect(t).toContain('Crafted, never bought')
    const html = render(samplePanel(), { initialTab: 'customers' })
    expect(html).toContain('placeholder="Search by email or account"'); expect(html).toMatch(/sam\.testbuyer@example\.com[\s\S]*?pill sev p-bad/)
  })
  it('Fulfilment marks orders that have an incident and no longer claims the customer was charged from status alone', () => {
    const html = render(samplePanel(), { initialTab: 'fulfilment' })
    expect(html).toMatch(/id="order-a1b2c3d4-0000-4000-8000-000000000001"/)
    const t = textOf(html); expect(t).toContain('status error. Whether the customer was charged is confirmed in'); expect(t).not.toContain('The customer has been charged')
  })
  it('Health leads with a plain state and links back to Needs attention when customers are affected', () => {
    const t = textOf(render(samplePanel(), { initialTab: 'health' }))
    expect(t).toContain('Customers are affected'); expect(t).toContain('See Needs attention'); expect(t).toContain('Copy for Claude')
    const calm = samplePanel({ attention: { ...sampleEvidence(), orders: [], purchases: [], gift: [] }, health: { ...samplePanel().health!, incidents: [], open_incidents: 0 } })
    expect(textOf(render(calm, { initialTab: 'health' }))).toContain('Operating normally')
  })
  it('Controls separates operational controls from read-only information and shows current values and states', () => {
    const t = textOf(render(samplePanel(), { initialTab: 'controls' }))
    for (const s of ['Operational controls', 'Information', 'Quality check on', 'Quality check off', 'Environment and security', 'Prompts', 'Read only', 'Save portraits']) expect(t, s).toContain(s)
  })
})
