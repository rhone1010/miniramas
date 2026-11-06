import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }) }))

// The Supabase client is replaced: no network, no database. rpc() answers from `answers`.
const answers = vi.hoisted(() => ({ map: new Map<string, { data?: unknown; error?: { code?: string; message: string } }>() }))
vi.mock('@/lib/supabase', () => ({
  supabaseAdmin: {
    rpc: async (fn: string) => answers.map.get(fn) ?? { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${fn}` } },
    // Table reads (migration 070 acknowledgements): the table is not installed in this scenario.
    from: () => { const q: any = { select: () => q, is: () => q, order: () => q, limit: async () => ({ data: null, error: { code: '42P01', message: 'relation does not exist' } }) }; return q },
  },
}))

import { rpcState, getAll } from '../panel-data'
import { ActivitySection, AiOpsSection } from '../../../app/admin/ops-sections'
import { AI_RATE_CENTS, estimateAttemptsCents } from '../ai-rates'
import type { Activity, AiOps } from '../panel-types'

const root = path.resolve(__dirname, '../../..')
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8')

const activity: Activity = {
  days: 7,
  headline: { visitors: 120, sessions: 150, page_views: 600, registrants: 9, signed_in_users: 14, returning_visitors: 31, active_now: 4, last_24h: 40, reached_checkout: 11, purchasers: 3 },
  daily: [{ day: '2026-11-04', visitors: 30, sessions: 41, page_views: 160, registrants: 2 }],
  devices: [{ device: 'mobile', visitors: 80, sessions: 100 }],
  pages: [{ path: '/portraits.html', page_views: 300, visitors: 90 }],
  countries: [{ country: 'US', visitors: 100 }],
  pages_tracked: 14,
}
const aiOps: AiOps = {
  days: 7,
  portraits_qa: [{ series: 'portraits', requests: 100, passed: 70, failed: 10, errored: 5, rejected: 8, redirected: 2, stuck: 1, first_pass: 50, attempts: 130, p50_ms: 22000, p95_ms: 61000, est_cost_cents: 840 }],
  crafts: [{ series: 'pets', requested: 40, people: 12, credits_spent: 40 }, { series: 'portraits', requested: 90, people: 30, credits_spent: 90 }],
  delivered: [{ series: 'pets', pieces: 33 }],
  gift: {
    generations: { requests: 50, ready: 40, failed: 4, in_flight: 2, free_kind: 35, paid_kind: 10, correction_kind: 5, attempts: 60, timed: 38, p50_ms: 18000, p95_ms: 52000 },
    previews: { requests: 30, ready: 28, failed: 1, in_flight: 1, attempts: 34, timed: 25, p50_ms: 9000, p95_ms: 20000 },
  },
  errors: [{ area: 'pets', incidents: 2, occurrences: 7 }],
}

beforeEach(() => answers.map.clear())

describe('data layer: why there is no data', () => {
  it('a function that is not installed yet (migration 064 not applied) is reported as not_installed, not as a failure', async () => {
    const r = await rpcState('panel_activity', { days: 7 })
    expect(r).toEqual({ data: null, state: 'not_installed' })
  })
  it('any other database error is an error state with no data', async () => {
    answers.map.set('panel_ai_ops', { error: { code: '57014', message: 'statement timeout' } })
    expect(await rpcState('panel_ai_ops')).toEqual({ data: null, state: 'error' })
  })
  it('a good answer passes straight through', async () => {
    answers.map.set('panel_activity', { data: activity })
    expect(await rpcState('panel_activity')).toEqual({ data: activity, state: 'ok' })
  })
  it('the original seven panel functions are untouched when 064 is missing: getAll still returns them and flags only the new sections', async () => {
    for (const fn of ['panel_overview', 'panel_engine', 'panel_marketing', 'panel_customers', 'panel_fulfilment', 'panel_health', 'panel_controls']) answers.map.set(fn, { data: { fn } })
    const all = await getAll(7)
    expect(all.overview).toEqual({ fn: 'panel_overview' })
    expect(all.controls).toEqual({ fn: 'panel_controls' })
    expect(all.activity).toBeNull(); expect(all.aiOps).toBeNull()
    expect(all.attention).toBeNull()
    expect(all.sections).toEqual({ activity: 'not_installed', aiOps: 'not_installed', attention: 'not_installed', acks: 'not_installed' })
    expect(all.acks).toBeNull()
  })
})

describe('Live activity section', () => {
  const html = renderToStaticMarkup(createElement(ActivitySection, { a: activity }))
  it('keeps page views and visitors as separate numbers, and says what each means', () => {
    expect(html).toContain('Visitors'); expect(html).toContain('120')
    expect(html).toContain('Page views'); expect(html).toContain('600')
    expect(html).toContain('each browser counted once')
    expect(html).toContain('every page load, repeats included')
    expect(html).toContain('4.0 page views per session')
  })
  it('shows registrations, sessions and returning visitors', () => {
    expect(html).toContain('Registrations'); expect(html).toContain('31 returning'); expect(html).toContain('150')
  })
  it('keeps paid commerce apart from beta activity', () => {
    expect(html).toContain('paid commerce, kept apart from beta activity')
    expect(html).toContain('Purchasers')
  })
  it('labels the numbers as recorded, never as estimates', () => {
    expect(html).toContain('Recorded'); expect(html).not.toContain('>Estimate<')
  })
  it('states the tracking coverage gap honestly', () => {
    expect(html).toMatch(/from 5 November 2026,\s+on the homepage, gallery, community pages and the Gift Shop wizard/)
    expect(html).toMatch(/Earlier visits to those four were not recorded/)
    expect(html).toMatch(/decline analytics are never counted/)
    expect(html).not.toMatch(/do not load the tracker/)
  })
  it('shows a plain not-installed message before migration 064, and an error message otherwise', () => {
    expect(renderToStaticMarkup(createElement(ActivitySection, { a: null, state: 'not_installed' }))).toContain('migration 064')
    expect(renderToStaticMarkup(createElement(ActivitySection, { a: null, state: 'error' }))).toContain('Could not be loaded')
  })
})

describe('AI operations section', () => {
  const html = renderToStaticMarkup(createElement(AiOpsSection, { o: aiOps }))
  it('separates RECORDED figures from the ESTIMATE and labels the cost as one', () => {
    expect(html).toContain('Recorded'); expect(html).toContain('Estimate')
    expect(html).toContain('not a provider invoice')
  })
  it('prices Gift attempts as a lower bound: attempts x the NB2 rate, scoring calls not included', () => {
    expect(estimateAttemptsCents(94)).toBe(470)
    expect(html).toContain('≥ $4.70')
    expect(html).toContain('scoring calls are not recorded')
  })
  it('shows Portraits latency, failures and stuck jobs', () => {
    expect(html).toContain('22s'); expect(html).toContain('61s')
    expect(html).toContain('Stuck')
    expect(html).toContain('70 of 100 renders'); expect(html).toContain('70%')
  })
  it('shows requests and saved pieces per Series, and says they are not one pass rate', () => {
    expect(html).toContain('Pets'); expect(html).toContain('Effects requested'); expect(html).toContain('Pieces saved')
    expect(html).toContain('two records, not one pass rate')
  })
  it('keeps free/beta generations apart from paid ones', () => {
    expect(html).toContain('Free / beta generations'); expect(html).toContain('Paid generations')
    expect(html).toContain('separate from free and beta')
  })
  it('names what is not recorded anywhere yet instead of implying it', () => {
    expect(html).toContain('Not recorded anywhere yet')
    expect(html).toContain('which model served each request')
  })
  it('is not installed message before 064', () => {
    expect(renderToStaticMarkup(createElement(AiOpsSection, { o: null, state: 'not_installed' }))).toContain('migration 064')
  })
})

describe('estimates cannot drift from the generator', () => {
  it('AI_RATE_CENTS equals the QA_COST table the Portraits generator prices qa_log.cost_cents with', () => {
    const src = read('app', 'api', 'v1', 'portraits', 'generate', 'route.ts')
    const m = src.match(/const QA_COST = \{([^}]*)\}/)!
    expect(m).toBeTruthy()
    const rates = Object.fromEntries([...m[1].matchAll(/(\w+):\s*(\d+)/g)].map(x => [x[1], Number(x[2])]))
    expect(rates.gate).toBe(AI_RATE_CENTS.gate)
    expect(rates.nb2).toBe(AI_RATE_CENTS.nb2)
    expect(rates.gptImage).toBe(AI_RATE_CENTS.gptImage)
  })
})

describe('migration 064 is read-only, aggregate-only and service_role-only', () => {
  const sql = read('supabase', 'migrations', '064_admin_operations.sql').replace(/--[^\n]*/g, '')
  it('creates only the two functions: no table, column, index, trigger or data change', () => {
    expect(sql).not.toMatch(/\b(create\s+table|alter\s+table|create\s+index|create\s+trigger|insert\s+into\s+public|update\s+public|delete\s+from|truncate|drop\s)/i)
    expect([...sql.matchAll(/create or replace function public\.(\w+)/g)].map(m => m[1]).sort()).toEqual(['panel_activity', 'panel_ai_ops'])
  })
  it('returns no identifier: nothing selects an email, owner key, user id, anon id, IP or user agent for output', () => {
    // owner_key and anon_id / user_id / session_id appear only inside count(distinct ...) aggregates.
    const outside = sql.replace(/count\s*\(\s*distinct\s+[\w.]+\s*\)/gi, 'COUNT').replace(/\bwhere\b[^,)]*/gi, '')
    expect(outside).not.toMatch(/\bemail\b|\bip\b|\bua\b|referrer/i)
    expect(outside).not.toMatch(/select[^;]*\b(owner_key|anon_id|user_id)\b[^;]*from\s+e\b(?![^;]*count)/i)
  })
  it('is callable by service_role only', () => {
    expect(sql).toMatch(/revoke all on function public\.panel_activity\(int\) from public, anon, authenticated/)
    expect(sql).toMatch(/revoke all on function public\.panel_ai_ops\(int\)\s+from public, anon, authenticated/)
    expect(sql).toMatch(/grant execute on function public\.panel_activity\(int\) to service_role/)
    expect(sql).toMatch(/grant execute on function public\.panel_ai_ops\(int\)\s+to service_role/)
    expect(sql).not.toMatch(/to\s+(anon|authenticated|public)\b/)
  })
})

describe('authorization and scope', () => {
  it('the data is loaded only after the server-side Admin check, in the existing page; no new API endpoint was added', () => {
    const page = read('app', 'admin', 'page.tsx')
    expect(page.indexOf("if (!(await isAdmin())) redirect('/admin/login')")).toBeGreaterThan(-1)
    expect(page.indexOf('isAdmin()')).toBeLessThan(page.indexOf('getAll('))
    const routes = fs.readdirSync(path.join(root, 'app', 'api', 'admin'))
    // 'journeys' is the one endpoint added after increment 1 (Phase 2 journey explorer); its Admin-first check is tested in journey-model.test.ts.
    expect(routes.sort()).toEqual(['acks', 'auth', 'incidents', 'journeys', 'print-assets', 'rejection-patterns', 'settings'])   // acks: Needs attention acknowledgements (070), tested in incident-acks.test.ts
    expect(read('app', 'api', 'admin', 'journeys', 'route.ts').indexOf('isAdmin()')).toBeLessThan(read('app', 'api', 'admin', 'journeys', 'route.ts').indexOf('loadJourney('))
  })
  it('the client bundle never imports Supabase through the new section', () => {
    expect(read('app', 'admin', 'ops-sections.tsx')).not.toMatch(/@\/lib\/supabase|panel-data/)
  })
  it('the event list holds no effect-view or Curator-view event (those cannot be observed without editing the pages)', () => {
    const names = read('lib', 'analytics', 'event-names.ts')
    expect(names).toContain("'page_view'"); expect(names).not.toMatch(/effect_view|curator_view/)
  })
})
