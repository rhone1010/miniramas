import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }) }))

import Panel, { EngineTab } from '../../../app/admin/panel'
import type { Engine, PanelData } from '../panel-types'

// The shape panel_engine() returns (supabase/migrations/017_panel_functions.sql, "Cost per render, not per piece").
const engine: Engine = {
  days: 30, renders_all_time: 1200, renders_recent: 300, first_pass_pct: 71, kept_pieces: 410,
  cost_total_cents: 5400, cost_per_render: 0.045, cost_per_passed: 0.07, attributed: 90,
  outcomes: { passed: 771, failed: 200, rejected: 150, redirected: 79 },
  by_finish: [{ finish: 'oil', crafted: 120, first_pct: 70, avg_attempts: 1.4, likeness: 8.1, cost_each: 0.05 }],
}
const data = (e: Engine | null): PanelData => ({ overview: null, engine: e, marketing: null, customers: null, fulfilment: null, health: null, controls: null })

describe('Engine tab reads the fields panel_engine() actually returns', () => {
  const html = renderToStaticMarkup(createElement(EngineTab, { d: data(engine) }))

  it('shows cost per render and per passed render from the typed fields (these cards used to read removed fields and always showed a dash)', () => {
    expect(html).toContain('Cost per render')
    expect(html).toContain('$0.045')
    expect(html).toContain('$0.07 per passed render')
  })
  it('shows the kept-piece count instead of the removed "renders per kept piece" ratio', () => {
    expect(html).toContain('Kept pieces')
    expect(html).toContain('410')
    expect(html).toContain('1,200 renders')
    expect(html).toContain('90 attributed')
    expect(html).not.toMatch(/per kept piece/i)
  })
  it('the other figures are unchanged', () => {
    expect(html).toContain('Renders')
    expect(html).toContain('1,200')
    expect(html).toContain('First-pass rate')
    expect(html).toContain('71%')
    expect(html).toContain('Where renders end')
  })
  it('missing cost values render a dash, not "undefined" or "null"', () => {
    const blank = renderToStaticMarkup(createElement(EngineTab, { d: data({ ...engine, cost_per_render: null, cost_per_passed: null }) }))
    expect(blank).not.toMatch(/undefined|null|NaN/)
    expect(blank).toContain('—')
  })
  it('no engine data still renders the empty state', () => {
    expect(() => renderToStaticMarkup(createElement(EngineTab, { d: data(null) }))).not.toThrow()
  })
})

describe('the removed field names are gone from the panel source', () => {
  it('panel.tsx no longer references cost_per_kept or renders_per_kept', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../../app/admin/panel.tsx'), 'utf8')
    expect(src).not.toMatch(/cost_per_kept|renders_per_kept/)
  })
})

describe('banner reports the secure-session state', () => {
  const render = (sessions: any) => renderToStaticMarkup(createElement(Panel as any, {
    data: data(null), days: 7, env: 'sandbox', adminEnv: { env: 'production', writesAllowed: true, overridden: false, database: 'abcd…mnop', sessions },
  }))
  it('says so when the flag is on but migration 063 is not installed', () => {
    expect(render('flag_on_migration_missing')).toContain('SECURE SESSIONS NOT ACTIVE: migration 063 is not installed')
  })
  it('says secure sessions are on when active, and nothing extra when off', () => {
    expect(render('active')).toContain('secure sessions on')
    const off = render('off')
    expect(off).not.toContain('secure sessions')
    expect(off).not.toContain('SECURE SESSIONS')
  })
})
