import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

// ── mocks: no network, no database. The Admin check and the rpc answers are controlled here. ──
const gate = vi.hoisted(() => ({ admin: true }))
const rpc = vi.hoisted(() => ({ calls: [] as Array<{ fn: string; args: Record<string, any> }>, answers: new Map<string, { data?: unknown; error?: { code?: string; message: string } }>() }))
vi.mock('@/lib/admin/auth', () => ({ isAdmin: async () => gate.admin }))
vi.mock('@/lib/supabase', () => ({
  supabaseAdmin: { rpc: async (fn: string, args: Record<string, any>) => { rpc.calls.push({ fn, args }); return rpc.answers.get(fn) ?? { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${fn}` } } } },
}))

import { GET } from '../../../app/api/admin/journeys/route'
import { layoutJourney, MAX_PER_COLUMN, OTHER, nodeKey } from '../journey-layout'
import { parseJourneyQuery, journeyQueryString } from '../journey-params'
import { pctOf, funnelRows, nextSteps, buildPathTree, constraintsFromPath, constraintsFromNode, constraintsFromLink, sameConstraints, coverageFor, trackingNote, inSelection } from '../journey-stats'
import type { JourneyTree, JourneyTable } from '../journey-types'

const root = path.resolve(__dirname, '../../..')
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'journey-sql-output.json'), 'utf8')) as { tree: JourneyTree; table: JourneyTable; tree_mobile: JourneyTree; table_mobile: JourneyTable }
const tree = fx.tree

beforeEach(() => { gate.admin = true; rpc.calls.length = 0; rpc.answers.clear() })

describe('layout: a Sankey whose geometry means what it shows', () => {
  const L = layoutJourney(tree, { depth: 5, width: 920, height: 430, pad: { top: 34, bottom: 14, left: 8, right: 190 } })
  const byKey = new Map(L.nodes.map(n => [n.key, n]))

  it('one scale for the whole diagram: node height and link width are both sessions x scale', () => {
    expect(L.scale).toBeGreaterThan(0)
    for (const n of L.nodes) expect(n.h).toBeCloseTo(n.sessions * L.scale, 6)
    for (const l of L.links) expect(l.width).toBeCloseTo(l.sessions * L.scale, 6)
  })
  it('a busier step is drawn taller: the heaviest entry is the tallest bar in its column', () => {
    const col1 = L.nodes.filter(n => n.pos === 1).sort((a, b) => b.h - a.h)
    expect(col1[0].label).toBe('/portraits.html'); expect(col1[0].sessions).toBe(3)
  })
  it('nothing overlaps inside a column and everything stays inside the picture', () => {
    for (let pos = 1; pos <= 5; pos++) {
      const col = L.nodes.filter(n => n.pos === pos).sort((a, b) => a.y - b.y)
      for (let i = 1; i < col.length; i++) expect(col[i].y).toBeGreaterThanOrEqual(col[i - 1].y + col[i - 1].h - 1e-6)
    }
    for (const n of L.nodes) { expect(n.y).toBeGreaterThanOrEqual(0); expect(n.y + n.h).toBeLessThanOrEqual(L.height); expect(n.x + n.w).toBeLessThanOrEqual(L.width) }
  })
  it('the busiest link has full intensity and none exceeds it', () => {
    expect(Math.max(...L.links.map(l => l.intensity))).toBe(1)
    expect(L.links.every(l => l.intensity > 0 && l.intensity <= 1)).toBe(true)
    expect(L.links.find(l => l.sessions === 3)!.intensity).toBe(1)
  })
  it('what flows into a step never exceeds the step, and what flows out never exceeds it either', () => {
    for (const n of L.nodes) {
      const into = L.links.filter(l => l.to === n.key).reduce((s, l) => s + l.width, 0)
      const out = L.links.filter(l => l.from === n.key).reduce((s, l) => s + l.width, 0)
      expect(into).toBeLessThanOrEqual(n.h + 1e-6); expect(out).toBeLessThanOrEqual(n.h + 1e-6)
    }
  })
  it('shows who left at each step as a part of the bar, sized by the same scale', () => {
    const n = byKey.get(nodeKey(1, '/pets-foyer.html'))!
    expect(n.exits).toBe(1); expect(n.exitH).toBeCloseTo(1 * L.scale, 6)
  })
  it('cut short at 2 steps, the sessions that carry on beyond are shown, not lost', () => {
    const s = layoutJourney(tree, { depth: 2, width: 920, height: 430 })
    const photo = s.nodes.find(n => n.pos === 2 && n.label === 'Photo uploaded')!
    expect(photo.sessions).toBe(3); expect(photo.exits).toBe(1); expect(photo.beyond).toBe(2)
    expect(s.nodes.every(n => n.pos <= 2)).toBe(true)
  })
  it('percentages are of ALL sessions in range', () => {
    expect(byKey.get(nodeKey(1, '/portraits.html'))!.pct).toBeCloseTo(3 / 6, 6)
  })
  it('folds a long tail into one "Other steps" node without losing sessions', () => {
    const many: JourneyTree = { ...tree, meta: { ...tree.meta, sessions: 60 }, links: [], exits: [], paths: [], nodes: Array.from({ length: 12 }, (_, i) => ({ pos: 1, label: `/p${i}.html`, sessions: 10 - (i > 8 ? 0 : 0) + (12 - i), visitors: 1, page_views: 1 })) }
    const m = layoutJourney(many, { depth: 1, width: 600, height: 400 })
    const col = m.nodes.filter(n => n.pos === 1)
    expect(col).toHaveLength(MAX_PER_COLUMN)
    expect(col.some(n => n.label === OTHER)).toBe(true)
    expect(col.reduce((s, n) => s + n.sessions, 0)).toBe(many.nodes.reduce((s, n) => s + n.sessions, 0))
  })
  it('is deterministic and handles an empty tree', () => {
    expect(JSON.stringify(layoutJourney(tree, { depth: 3, width: 900, height: 400 }))).toBe(JSON.stringify(layoutJourney(tree, { depth: 3, width: 900, height: 400 })))
    const empty = layoutJourney({ ...tree, nodes: [], links: [], exits: [], paths: [], meta: { ...tree.meta, sessions: 0 } }, { depth: 5, width: 900, height: 400 })
    expect(empty.nodes).toEqual([]); expect(empty.links).toEqual([])
  })
})

describe('statistics', () => {
  it('percentages round to one decimal and never divide by zero', () => { expect(pctOf(1, 3)).toBe(33.3); expect(pctOf(2, 3)).toBe(66.7); expect(pctOf(5, 0)).toBeNull() })

  it('milestones are shares of all sessions and cannot exceed 100% (no fake "conversion")', () => {
    const rows = funnelRows(fx.table.funnel)
    expect(rows.map(r => [r.stage, r.reached, r.ofAll])).toEqual([
      ['Landed', 6, 100], ['Photo uploaded', 3, 50], ['Curator', 1, 16.7], ['Generation started', 3, 50], ['Request succeeded', 1, 16.7],
      ['Generation completed', 0, 0], ['Quality passed', 0, 0], ['Checkout opened', 1, 16.7], ['Purchase', 1, 16.7],
    ])
    expect(rows.every(r => r.ofAll! <= 100)).toBe(true)
  })

  it('step to step, no selection: where visitors enter', () => {
    const n = nextSteps(tree, [])
    expect(n).toMatchObject({ basis: 'entry', base: 6 })
    expect(n.rows.map(r => [r.label, r.sessions, r.pct])).toEqual([['/portraits.html', 3, 50], ['/pets-foyer.html', 2, 33.3], ['/groups.html', 1, 16.7]])
  })
  it('step to step, a path: conversion to each next step and the drop-off, from the recorded path counts', () => {
    const n = nextSteps(tree, constraintsFromPath(['/portraits.html', 'Photo uploaded']))
    expect(n).toMatchObject({ basis: 'path', base: 3 })
    expect(n.rows.map(r => [r.label, r.sessions, r.pct]).sort()).toEqual([['Curator', 1, 33.3], ['Generation started', 1, 33.3]])
    expect(n.exited).toEqual({ sessions: 1, pct: 33.3 })                      // S5 uploaded and then left
    const conv = n.rows.reduce((s, r) => s + r.sessions, 0) + n.exited!.sessions
    expect(conv).toBe(n.base)                                                 // every session either continued or left: nothing missing, nothing doubled
  })
  it('step to step, a single step anywhere in the journey: its outgoing links and exits, whatever came before', () => {
    const n = nextSteps(tree, constraintsFromNode(2, 'Photo uploaded'))
    expect(n).toMatchObject({ basis: 'step', base: 3 })
    expect(n.exited).toEqual({ sessions: 1, pct: 33.3 })
  })
  it('step to step, at the deepest recorded level it says it cannot know rather than invent', () => {
    const deep = nextSteps({ ...tree, depth: 2 }, constraintsFromPath(['/portraits.html', 'Photo uploaded']))
    expect(deep.exited).toBeNull(); expect(deep.rows).toEqual([])
  })
  it('a selection that is not in the data gives an honest empty answer', () => {
    expect(nextSteps(tree, constraintsFromPath(['/nope.html'])).basis).toBe('none')
  })

  it('builds the path tree from prefix counts, with the share that ended at each step', () => {
    const roots = buildPathTree(tree.paths, 5)
    expect(roots.map(r => [r.label, r.sessions])).toEqual([['/portraits.html', 3], ['/pets-foyer.html', 2], ['/groups.html', 1]])
    const p = roots[0]
    expect(p.children.map(c => c.label)).toEqual(['Photo uploaded']); expect(p.children[0].ended).toBe(1)
    expect(buildPathTree(tree.paths, 1).every(r => r.children.length === 0)).toBe(true)     // depth honoured
  })

  it('selection: a node, a link and a path become constraints; "Other steps" cannot be selected; toggling compares exactly', () => {
    expect(constraintsFromNode(2, 'Photo uploaded')).toEqual([{ pos: 2, label: 'Photo uploaded' }])
    expect(constraintsFromNode(2, OTHER)).toEqual([])
    expect(constraintsFromLink(nodeKey(1, '/portraits.html'), nodeKey(2, 'Photo uploaded'))).toEqual([{ pos: 1, label: '/portraits.html' }, { pos: 2, label: 'Photo uploaded' }])
    expect(constraintsFromLink(nodeKey(1, '/a'), nodeKey(2, OTHER))).toEqual([])
    expect(sameConstraints(constraintsFromPath(['/a', 'b']), [{ pos: 1, label: '/a' }, { pos: 2, label: 'b' }])).toBe(true)
    expect(sameConstraints(constraintsFromPath(['/a']), constraintsFromPath(['/a', 'b']))).toBe(false)
    expect(inSelection([], 3, 'x')).toBe(true); expect(inSelection([{ pos: 1, label: '/a' }], 1, '/a')).toBe(true); expect(inSelection([{ pos: 1, label: '/a' }], 1, '/b')).toBe(false)
  })

  it('coverage: never recorded is "never", recorded since inside the range is "partial", recorded before it is "full"', () => {
    const now = Date.parse('2026-11-05T12:00:00Z'), day = 86400000
    const first = {
      page_view: { first: new Date(now - 40 * day).toISOString(), events: 900 },
      craft_start: { first: new Date(now - 2 * day).toISOString(), events: 12 },
      purchase_complete: { first: new Date(now - 3 * day).toISOString(), events: 0 },
    }
    const c = Object.fromEntries(coverageFor(first, 7, now).map(x => [x.event, x.state]))
    expect(c.page_view).toBe('full'); expect(c.craft_start).toBe('partial'); expect(c.purchase_complete).toBe('never'); expect(c.checkout_open).toBe('never')
    expect(coverageFor(first, 365, now).find(x => x.event === 'page_view')!.state).toBe('partial')   // first seen 40 days ago, inside a 12-month range
    expect(coverageFor(first, 30, now).find(x => x.event === 'page_view')!.state).toBe('full')
    expect(coverageFor(first, 1, now).find(x => x.event === 'craft_start')!.state).toBe('full')      // recorded 2 days ago: the last 24 hours are fully covered
  })
  it('says tracking began inside the range, and says nothing when the range is fully covered', () => {
    const t = { ...tree, coverage: { tracking_since: '2026-11-03T00:00:00Z', first_seen: {} } }
    expect(trackingNote(t, 30, Date.parse('2026-11-05T00:00:00Z'))).toMatch(/Tracking began 2026-11-03.*unavailable, not zero/)
    expect(trackingNote(t, 1, Date.parse('2026-11-05T00:00:00Z'))).toBeNull()
    expect(trackingNote({ ...tree, coverage: { tracking_since: null, first_seen: {} } }, 30, Date.now())).toBeNull()
  })
})

describe('query parsing is strict', () => {
  const q = (s: string) => parseJourneyQuery(new URLSearchParams(s))
  it('defaults', () => { expect(q('')).toEqual({ ok: true, value: { parts: 'both', where: [], filters: { days: 7, device: 'all', series: 'all', source: 'all' } } }) })
  it('accepts only the listed ranges, devices, Series and a safe source name (lower-cased)', () => {
    expect(q('days=30&device=mobile&series=pets&source=Google.com').ok).toBe(true)
    expect((q('source=Google.com') as any).value.filters.source).toBe('google.com')
    for (const bad of ['days=2', 'days=abc', 'device=phone', 'series=all;drop', "source=x'; drop table events;--", 'source=' + 'a'.repeat(65), 'parts=all']) expect(q(bad).ok, bad).toBe(false)
  })
  it('validates the selection: at most 5 constraints, unique positions 1-5, a short printable label', () => {
    const w = (v: unknown) => q('where=' + encodeURIComponent(JSON.stringify(v)))
    expect(w([{ pos: 1, label: '/portraits.html' }, { pos: 2, label: 'Photo uploaded' }]).ok).toBe(true)
    for (const bad of [[{ pos: 0, label: 'x' }], [{ pos: 6, label: 'x' }], [{ pos: 1, label: 'a' }, { pos: 1, label: 'b' }], [{ pos: 1, label: '' }], [{ pos: 1, label: 'x'.repeat(161) }], [{ pos: 1, label: 'bad\u0000' }], [{ pos: 1.5, label: 'x' }], 'nope', { pos: 1 }, Array.from({ length: 6 }, (_, i) => ({ pos: i + 1, label: 'x' }))])
      expect(w(bad).ok, JSON.stringify(bad)).toBe(false)
    expect(q('where=not-json').ok).toBe(false)
  })
  it('round-trips through the client builder', () => {
    const f = { days: 30, device: 'mobile', series: 'pets', source: 'facebook' } as const
    const w = [{ pos: 1, label: '/pets-foyer.html' }]
    const r = q(journeyQueryString(f, w, 'table'))
    expect(r).toEqual({ ok: true, value: { filters: f, where: w, parts: 'table' } })
  })
})

describe('the API route: Admin only, aggregates only, parameters bound', () => {
  const get = (qs = '') => GET(new Request('http://x/api/admin/journeys' + (qs ? '?' + qs : '')) as never)
  const install = () => { rpc.answers.set('panel_journey', { data: fx.tree }); rpc.answers.set('panel_journey_table', { data: fx.table }) }

  it('refuses without an Admin session and does not touch the database or read the query', async () => {
    gate.admin = false; install()
    const r = await get('days=7&where=' + encodeURIComponent('[{"pos":1,"label":"x"}]'))
    expect(r.status).toBe(401); expect(await r.json()).toEqual({ error: 'unauthorized' }); expect(rpc.calls).toHaveLength(0)
    expect((await get('days=999')).status).toBe(401)              // even a bad query is a 401 first: the check comes before parsing
  })
  it('the check is the first thing the route does (source order)', () => {
    const src = fs.readFileSync(path.join(root, 'app', 'api', 'admin', 'journeys', 'route.ts'), 'utf8')
    expect(src.indexOf('isAdmin()')).toBeGreaterThan(-1)
    expect(src.indexOf('isAdmin()')).toBeLessThan(src.indexOf('parseJourneyQuery('))
    expect(src.indexOf('isAdmin()')).toBeLessThan(src.indexOf('loadJourney('))
  })
  it('a bad query is a 400 naming the field, and reaches no database', async () => {
    install()
    const r = await get('device=phone')
    expect(r.status).toBe(400); expect(await r.json()).toEqual({ error: 'bad_query', field: 'device' }); expect(rpc.calls).toHaveLength(0)
  })
  it('answers with both reports, never cached', async () => {
    install()
    const r = await get('')
    expect(r.status).toBe(200); expect(r.headers.get('cache-control')).toBe('no-store')
    const j = await r.json()
    expect(j.state).toBe('ok'); expect(j.ok).toBe(true); expect(j.tree.meta.sessions).toBe(6); expect(j.table.totals.visitors).toBe(5)
  })
  it('passes the filters and the selection as bound parameters, "all" as null, depth always 5', async () => {
    install()
    const where = [{ pos: 1, label: "/x'; drop table events;--" }]
    await get('days=30&device=mobile&series=pets&source=facebook&where=' + encodeURIComponent(JSON.stringify(where)))
    const t = rpc.calls.find(c => c.fn === 'panel_journey')!, b = rpc.calls.find(c => c.fn === 'panel_journey_table')!
    expect(t.args).toEqual({ days: 30, p_device: 'mobile', p_series: 'pets', p_source: 'facebook', p_depth: 5 })
    expect(b.args).toEqual({ days: 30, p_device: 'mobile', p_series: 'pets', p_source: 'facebook', p_where: where })    // an object, never SQL text
    rpc.calls.length = 0
    await get('')
    expect(rpc.calls.find(c => c.fn === 'panel_journey')!.args).toEqual({ days: 7, p_device: null, p_series: null, p_source: null, p_depth: 5 })
  })
  it('parts=table recomputes only the table (selecting a node does not rebuild the tree)', async () => {
    install()
    const j = await (await get('parts=table')).json()
    expect(rpc.calls.map(c => c.fn)).toEqual(['panel_journey_table']); expect(j.tree).toBeNull(); expect(j.table).not.toBeNull()
  })
  it('before migration 065 the answer is "not_installed" (200), not a failure', async () => {
    const r = await get('')
    expect(r.status).toBe(200); expect(await r.json()).toMatchObject({ ok: false, state: 'not_installed', tree: null, table: null })
  })
  it('any other database error is "error" with no data', async () => {
    rpc.answers.set('panel_journey', { error: { code: '57014', message: 'statement timeout' } }); rpc.answers.set('panel_journey_table', { data: fx.table })
    expect(await (await get('')).json()).toMatchObject({ ok: false, state: 'error' })
  })
  it('what comes back holds no visitor, session, email or owner identifier', async () => {
    install()
    const blob = JSON.stringify(await (await get('')).json())
    expect(blob).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/)
    expect(blob).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
    expect(blob).not.toMatch(/anon_id|session_id|owner_key|user_id|ip_hash/)
  })
})

describe('migration 065 is read-only, aggregate-only and service_role-only', () => {
  const sql = fs.readFileSync(path.join(root, 'supabase', 'migrations', '065_admin_journeys.sql'), 'utf8').replace(/--[^\n]*/g, '')
  it('creates only functions: no table, column, index, trigger or data change', () => {
    expect(sql).not.toMatch(/\b(create\s+table|alter\s+table|create\s+index|create\s+trigger|insert\s+into|update\s+public|delete\s+from|truncate|drop\s)/i)
    expect([...sql.matchAll(/create or replace function public\.(\w+)/g)].map(m => m[1]).sort())
      .toEqual(['journey_series', 'journey_sessions', 'journey_step', 'panel_journey', 'panel_journey_table'])
  })
  it('reads no content: nothing selects an email, IP, user agent, owner key, prompt or image', () => {
    expect(sql).not.toMatch(/\b(email|ip_hash|\bip\b|\bua\b|owner_key|prompt|image)\b/i)
  })
  it('every function is service_role only', () => {
    for (const f of ['journey_step(text, text, jsonb)', 'journey_series(text)', 'journey_sessions(int)', 'panel_journey(int, text, text, text, int)', 'panel_journey_table(int, text, text, text, jsonb)']) {
      expect(sql).toContain(`revoke all on function public.${f}`)
      expect(sql).toContain(`grant execute on function public.${f}`)
    }
    expect(sql).not.toMatch(/to\s+(anon|authenticated|public)\b/)
  })
})
