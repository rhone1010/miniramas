import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { browser, fakeResponse, CONSENT, TRACKER, type Sent } from './helpers/fake-browser'

const inserted = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>> }))
vi.mock('@/lib/supabase', () => ({ supabaseAdmin: { from: () => ({ insert: async (rows: Array<Record<string, unknown>>) => { inserted.rows.push(...rows); return { error: null } } }) } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 Mobile', 'x-vercel-ip-country': 'US' }) }))

import { POST as ingest } from '../../../app/api/v1/events/route'
import { cleanActionProps, ACTION_EVENTS } from '../../analytics/ingest'
import { EVENT_NAMES } from '../../analytics/event-names'
import { EVENT_FOR_STEP, coverageByEvent, coverageFor } from '../journey-stats'

const root = path.resolve(__dirname, '../../..')
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8').split(String.fromCharCode(13)).join('')
const gate = (o: Record<string, unknown> = {}) => JSON.stringify({ count: 1, series: 'portraits', presets: ['oil'], ...o })
const names = (ev: Sent) => ev.map(e => e.name)

describe('session_start: once per real session, not per page load', () => {
  it('the first page of a visit sends session_start then page_view', async () => {
    const b = browser()
    expect(names(await b.flush())).toEqual(['session_start', 'page_view'])
  })
  it('later page loads in the same tab and session send page_view only, and keep the same session id', async () => {
    const shared = { cookies: new Map<string, string>(), session: new Map<string, string>(), local: new Map<string, string>() }
    const first = browser({ ...shared, pathname: '/homepage.next.html' })
    const e1 = await first.flush()
    const second = browser({ ...shared, pathname: '/gallery.html', startAt: 1_790_000_060_000 })      // a minute later, same tab
    const e2 = await second.flush()
    const third = browser({ ...shared, pathname: '/community.html', startAt: 1_790_000_120_000 })
    const e3 = await third.flush()
    expect(names(e1)).toEqual(['session_start', 'page_view']); expect(names(e2)).toEqual(['page_view']); expect(names(e3)).toEqual(['page_view'])
    expect(new Set([...e1, ...e2, ...e3].map(e => e.session_id)).size).toBe(1)
    expect(new Set([...e1, ...e2, ...e3].map(e => e.anon_id)).size).toBe(1)
    expect([...e1, ...e2, ...e3].filter(e => e.name === 'page_view').map(e => e.path)).toEqual(['/homepage.next.html', '/gallery.html', '/community.html'])
  })
  it('the sequence keeps counting across page loads in a session (so order survives navigation)', async () => {
    const shared = { cookies: new Map<string, string>(), session: new Map<string, string>(), local: new Map<string, string>() }
    const e1 = await browser({ ...shared }).flush()
    const e2 = await browser({ ...shared, startAt: 1_790_000_060_000 }).flush()
    expect([...e1, ...e2].map(e => e.seq)).toEqual([1, 2, 3])
  })
  it('after 30 minutes idle a new session starts, with a new session_start, for the SAME visitor', async () => {
    const shared = { cookies: new Map<string, string>(), session: new Map<string, string>(), local: new Map<string, string>() }
    const e1 = await browser({ ...shared }).flush()
    const e2 = await browser({ ...shared, startAt: 1_790_000_000_000 + 31 * 60 * 1000 }).flush()
    expect(names(e2)).toEqual(['session_start', 'page_view'])
    expect(e2[0].session_id).not.toBe(e1[0].session_id); expect(e2[0].anon_id).toBe(e1[0].anon_id)
    expect(e2[0].props.is_new_visitor).toBe(false); expect(e1[0].props.is_new_visitor).toBe(true)
    expect(e2.map(e => e.seq)).toEqual([1, 2])                      // the counter restarts with the session
  })
  it('a new tab is a new session (sessionStorage is per tab) of the same visitor', async () => {
    const cookies = new Map<string, string>()
    const tabA = await browser({ cookies }).flush()
    const tabB = await browser({ cookies, startAt: 1_790_000_030_000 }).flush()
    expect(names(tabB)).toEqual(['session_start', 'page_view']); expect(tabB[0].session_id).not.toBe(tabA[0].session_id); expect(tabB[0].anon_id).toBe(tabA[0].anon_id)
  })
  it('the first row of EVERY session is a session_start, so reports can count either way and get the same number', async () => {
    const shared = { cookies: new Map<string, string>(), session: new Map<string, string>(), local: new Map<string, string>() }
    const all: Sent = []
    for (let i = 0; i < 4; i++) all.push(...(await browser({ ...shared, startAt: 1_790_000_000_000 + i * 60_000 }).flush()))
    expect(all.filter(e => e.name === 'session_start').length).toBe(new Set(all.map(e => e.session_id)).size)
  })
})

describe('generation: the request, the generation and the quality are recorded separately', () => {
  const run = async (status: number, headers: Record<string, string>, series = 'portraits') => {
    const b = browser({ fetchImpl: async () => fakeResponse(status, headers) })
    await b.flush()
    await b.call(`/api/v1/${series}/generate`, { method: 'POST', body: 'x' })
    return b.flush()
  }
  it('request succeeded + generation completed + quality passed', async () => {
    const ev = await run(200, { 'x-liten-generation': 'completed', 'x-liten-quality': 'passed' })
    expect(names(ev)).toEqual(['craft_complete', 'craft_quality'])
    expect(ev[1]).toMatchObject({ series: 'portraits', props: { series: 'portraits', generation: 'completed', quality: 'passed' } })
    expect(ev[0].props.status).toBe(200)
  })
  it('quality failed is still a succeeded request and a completed generation', async () => {
    const ev = await run(200, { 'x-liten-generation': 'completed', 'x-liten-quality': 'failed' }, 'pets')
    expect(names(ev)).toEqual(['craft_complete', 'craft_quality']); expect(ev[1].props).toMatchObject({ generation: 'completed', quality: 'failed' })
  })
  it('quality unavailable: completed with no verdict', async () => {
    const ev = await run(200, { 'x-liten-generation': 'completed', 'x-liten-quality': 'unavailable' }, 'groups')
    expect(ev[1].props).toMatchObject({ generation: 'completed', quality: 'unavailable', series: 'groups' })
  })
  it('a 200 that produced no image: request succeeded, generation NOT completed', async () => {
    const ev = await run(200, { 'x-liten-generation': 'incomplete', 'x-liten-quality': 'unavailable' })
    expect(names(ev)).toEqual(['craft_complete', 'craft_quality']); expect(ev[1].props.generation).toBe('incomplete')
  })
  it('a failed request records craft_fail only: there is no generation to judge', async () => {
    const ev = await run(502, { 'x-liten-generation': 'completed', 'x-liten-quality': 'passed' })
    expect(names(ev)).toEqual(['craft_fail']); expect(ev[0].props.status).toBe(502)
  })
  it('a route that sends no verdict records the request result and no quality event (nothing is guessed)', async () => {
    expect(names(await run(200, {}))).toEqual(['craft_complete'])
  })
  it('an unexpected quality word becomes "unavailable"; an unexpected generation word records nothing', async () => {
    expect((await run(200, { 'x-liten-generation': 'completed', 'x-liten-quality': '<script>' }))[1].props.quality).toBe('unavailable')
    expect(names(await run(200, { 'x-liten-generation': 'banana', 'x-liten-quality': 'passed' }))).toEqual(['craft_complete'])
  })
  it('reads response HEADERS only: the body is never read, cloned or consumed', async () => {
    const res = fakeResponse(200, { 'x-liten-generation': 'completed', 'x-liten-quality': 'passed' }, { result: { image_b64: 'SECRET' } })
    const b = browser({ fetchImpl: async () => res }); await b.flush()
    const got = await b.call('/api/v1/portraits/generate', { method: 'POST', body: 'x' })
    const ev = await b.flush()
    expect(got).toBe(res); expect(res.originalBodyReads).toBe(0); expect(res.cloneReads).toBe(0)
    expect(JSON.stringify(ev)).not.toContain('SECRET')
  })
})

describe('Gift Shop wizard: observed from its own API calls', () => {
  const gift = (fetchImpl?: (u: string, i?: any) => Promise<any>, shared: Parameters<typeof browser>[0] = {}) => browser({ pathname: '/gift-wizard.next.html', fetchImpl: fetchImpl ?? (async () => fakeResponse(200)), ...shared })
  it('records the whole journey in order, with effect ids only', async () => {
    const b = gift(); await b.flush()
    await b.call('/api/v1/gift/sessions', { method: 'POST', body: JSON.stringify({ image_b64: 'PHOTO'.repeat(200) }) })
    await b.call('/api/v1/gift/sessions/abc/effect', { method: 'POST', body: JSON.stringify({ effectId: 'oil' }) })
    await b.call('/api/v1/gift/sessions/abc/batches', { method: 'POST', body: JSON.stringify({ idempotencyKey: 'secret-key-123', effectIds: ['oil', 'marble', 5] }) })
    await b.call('/api/v1/gift/sessions/abc/generations', { method: 'POST', body: JSON.stringify({ productId: 'mug', anything: 'private' }) })
    await b.call('/api/v1/gift/sessions/abc/generations/g1/accept', { method: 'POST' })
    await b.call('/api/v1/gift/sessions/abc/generations/g1/add-to-cart', { method: 'POST', body: '{}' })
    await b.call('/api/v1/gift/sessions/abc/checkout', { method: 'POST', body: JSON.stringify({ disclosureAccepted: true }) })
    const ev = await b.flush()
    expect(names(ev)).toEqual(['gift_start', 'gift_effect', 'gift_preview', 'gift_generate', 'gift_accept', 'gift_cart', 'gift_checkout'])
    expect(ev[1].props.effects).toEqual(['oil']); expect(ev[2].props.effects).toEqual(['oil', 'marble'])
    const blob = JSON.stringify(ev)
    expect(blob).not.toMatch(/PHOTO|secret-key|private|disclosure|productId/)
  })
  it('a gift created from the collection is a start too', async () => {
    const b = gift(); await b.flush()
    await b.call('/api/v1/gift/sessions/from-collection', { method: 'POST', body: JSON.stringify({ previewId: 'p1' }) })
    expect(names(await b.flush())).toEqual(['gift_start'])
  })
  it('only successful calls are recorded as steps; a refused one records nothing', async () => {
    const b = gift(async () => fakeResponse(403)); await b.flush()
    await b.call('/api/v1/gift/sessions', { method: 'POST', body: '{}' }); await b.call('/api/v1/gift/sessions/abc/checkout', { method: 'POST', body: '{}' })
    expect(await b.flush()).toEqual([])
  })
  it('restoring an existing gift in a session that did not start one is a RESUME, reported once', async () => {
    const restore = fakeResponse(200, { 'content-length': '900' }, { current: { sessionId: 's1' }, recent: [] })
    const b = gift(async () => restore); await b.flush()
    await b.call('/api/v1/gift/sessions'); await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0))
    await b.call('/api/v1/gift/sessions'); await new Promise(r => setTimeout(r, 0))
    const ev = await b.flush()
    expect(names(ev)).toEqual(['gift_resume'])
    expect(restore.originalBodyReads).toBe(0)                      // the app's own response is untouched: only a clone was read, for one boolean
    expect(JSON.stringify(ev)).not.toContain('s1')
  })
  it('no current gift is not a resume; a reload after starting one in this session is not a resume either', async () => {
    const none = gift(async () => fakeResponse(200, {}, { current: null, recent: [] })); await none.flush()
    await none.call('/api/v1/gift/sessions'); await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0))
    expect(await none.flush()).toEqual([])
    const shared = { cookies: new Map<string, string>(), session: new Map<string, string>(), local: new Map<string, string>() }
    const starter = gift(async (u) => (u.endsWith('/gift/sessions') && u === '/api/v1/gift/sessions' ? fakeResponse(200, {}, { current: { x: 1 } }) : fakeResponse(200)), shared); await starter.flush()
    await starter.call('/api/v1/gift/sessions', { method: 'POST', body: '{}' })              // started a gift in this session
    await starter.call('/api/v1/gift/sessions')                                              // then the page restores it after a reload
    await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0))
    expect(names(await starter.flush())).toEqual(['gift_start'])
  })
  it('opening a gift by id counts as a resume only when this session did not start one', async () => {
    const b = gift(); await b.flush()
    await b.call('/api/v1/gift/sessions/s9')
    expect(names(await b.flush())).toEqual(['gift_resume'])
    const s = gift(); await s.flush()
    await s.call('/api/v1/gift/sessions', { method: 'POST', body: '{}' }); await s.call('/api/v1/gift/sessions/s9')
    expect(names(await s.flush())).toEqual(['gift_start'])
  })
  it('an oversized restore answer is ignored rather than read', async () => {
    const big = fakeResponse(200, { 'content-length': '900000' }, { current: { x: 1 } })
    const b = gift(async () => big); await b.flush()
    await b.call('/api/v1/gift/sessions'); await new Promise(r => setTimeout(r, 0))
    expect(await b.flush()).toEqual([]); expect(big.cloneReads).toBe(0)
  })
  it('ignores the wrong method, the polling GETs and unrelated paths', async () => {
    const b = gift(); await b.flush()
    await b.call('/api/v1/gift/sessions/abc/batches/1'); await b.call('/api/v1/gift/sessions/abc/availability'); await b.call('/api/v1/print/catalog')
    await b.call('/api/v1/gift/sessions/abc/effect')                                   // GET
    expect(await b.flush()).toEqual([])
  })
})

describe('consent is respected exactly as before, on every page', () => {
  it('nothing is captured, nothing is wrapped and nothing is sent without analytics consent', async () => {
    const b = browser({ consent: false, pathname: '/gift-wizard.next.html' })
    expect(b.win.track).toBeUndefined(); expect(b.win.fetch).toBe(b.baseFetch)
    await b.call('/api/v1/gift/sessions', { method: 'POST', body: '{}' })
    expect(await b.flush()).toEqual([])
  })
  it('withdrawing consent also clears the new per-session keys (event counter and Gift flags)', () => {
    expect(CONSENT).toMatch(/\['liten_sess','liten_sess_ts','liten_seq','liten_gift'\]\.forEach\(function\(n\)\{sessionStorage\.removeItem\(n\)\}\)/)
  })
  it('the consent script still honours the browser privacy signal and the stored choice', () => {
    expect(CONSENT).toContain('navigator.globalPrivacyControl!==true')
    expect(CONSENT).toContain("liten_consent_v1")
  })
  it('the tracker still starts only after consent allows analytics', () => {
    expect(TRACKER).toMatch(/function permitted\(\)\{return !!window\.LitenConsent\?\.allows\('analytics'\)\}\s*\n?\s*if\(!permitted\(\)\)return;/)
    const loader = read('public', 'track.js')
    expect(loader).toContain("window.LitenConsent?.allows('analytics')")
  })
})

describe('the four pages load the existing consent-gated tracker, and nothing else changed', () => {
  const TAG = '<script src="/track.js" defer></script>'
  for (const page of ['homepage.next.html', 'gallery.html', 'community.html', 'gift-wizard.next.html']) {
    it(`${page}: loads /track.js once, before </body>`, () => {
      const html = read('public', page)
      expect(html.split(TAG).length - 1).toBe(1)
      expect(html.indexOf(TAG)).toBeLessThan(html.lastIndexOf('</body>'))
    })
  }
  it('the homepage and the Gift wizard already load the shared masthead, which loads the existing consent banner (no second one is added)', () => {
    for (const page of ['homepage.next.html', 'gift-wizard.next.html']) expect(read('public', page)).toContain('/shared-masthead.next.js')
    expect(read('public', 'shared-masthead.next.js')).toContain("'/site-consent.next.js'")
  })
  it('the consent script refuses to load twice, so a page that gets it from two places shows one banner', () => {
    expect(CONSENT).toContain('if(window.LitenConsent)return;')
  })
  it('the Gift wizard page security policy already allows the tracker and its endpoint', () => {
    const html = read('public', 'gift-wizard.next.html')
    expect(html).toMatch(/script-src 'self'/); expect(html).toMatch(/connect-src 'self'/)
  })
  it('the other additions to those pages: none (one line each)', () => {
    // asserted against git by the delivery check; here: the tag is the only analytics reference
    for (const page of ['homepage.next.html', 'gallery.html', 'community.html']) expect(read('public', page).match(/track\.js/g)!.length).toBe(1)
  })
})

describe('ingest: the new events and the quality words', () => {
  const post = (events: unknown[]) => ingest(new Request('http://x/api/v1/events', { method: 'POST', body: JSON.stringify({ events }) }))
  const base = (name: string, extra: Record<string, unknown> = {}) => ({ name, anon_id: '00000000-0000-4000-8000-000000000001', session_id: '00000000-0000-4000-8000-000000000002', path: '/gift-wizard.next.html', ...extra })
  beforeEach(() => { inserted.rows.length = 0 })

  it('knows every new event, and every action event is on the allowlist', () => {
    for (const n of ['craft_quality', 'gift_start', 'gift_resume', 'gift_effect', 'gift_preview', 'gift_generate', 'gift_accept', 'gift_cart', 'gift_checkout']) { expect(EVENT_NAMES.has(n), n).toBe(true); expect(ACTION_EVENTS.has(n), n).toBe(true) }
  })
  it('craft_quality keeps only the two fixed words each; anything else is dropped', async () => {
    await post([base('craft_quality', { props: { series: 'pets', generation: 'completed', quality: 'failed', reason: 'free text', score: 0.4, image: 'AAAA' } })])
    expect(inserted.rows[0].props).toEqual({ series: 'pets', generation: 'completed', quality: 'failed' })
    inserted.rows.length = 0
    await post([base('craft_quality', { props: { generation: 'banana', quality: '<script>alert(1)</script>' } })])
    expect(inserted.rows[0].props).toEqual({})
  })
  it('gift events keep only effect ids and a status', async () => {
    await post([base('gift_preview', { props: { effects: ['oil', 'a b'], idempotencyKey: 'k', email: 'a@b.co', status: 200 } }), base('gift_resume', { props: { sessionId: 's1' } })])
    expect(inserted.rows.map(r => r.props)).toEqual([{ effects: ['oil'], status: 200 }, {}])
  })
  it('the cleaning function is bounded and pure', () => {
    expect(cleanActionProps({ generation: 'completed', quality: 'passed', extra: 1 })).toEqual({ generation: 'completed', quality: 'passed' })
  })
})

describe('definitions and labels agree across the code', () => {
  const sql = read('supabase', 'migrations', '065_admin_journeys.sql').replace(/--[^\n]*/g, '')
  it('every step label journey_step() can return is known to the UI (so none is ever silently unlabelled)', () => {
    const fn = sql.slice(sql.indexOf('create or replace function public.journey_step'), sql.indexOf('create or replace function public.journey_series'))
    const labels = [...fn.matchAll(/(?:then|else) '([^']+)'/g)].map(m => m[1])
    expect(labels.length).toBeGreaterThanOrEqual(20)
    const missing = labels.filter(l => !(l in EVENT_FOR_STEP))
    expect(missing).toEqual([])
  })
  it('every event named in journey_step is one the ingest route accepts', () => {
    const fn = sql.slice(sql.indexOf('create or replace function public.journey_step'), sql.indexOf('create or replace function public.journey_series'))
    const events = [...fn.matchAll(/when '([a-z_]+)'/g)].map(m => m[1])
    for (const e of events) expect(EVENT_NAMES.has(e), e).toBe(true)
  })
  it('session_start is never counted as a step or as a visit anywhere in the new SQL', () => {
    const all = ['064_admin_operations.sql', '065_admin_journeys.sql', '066_marketing_visits_definition.sql'].map(f => read('supabase', 'migrations', f).replace(/--[^\n]*/g, '')).join('\n')
    expect(all.replace(/'session_start'\s*\)/g, '').match(/filter \(where name = 'session_start'\)/)).toBeNull()
    expect(sql).not.toMatch(/when 'session_start'/)
  })
  it('coverage rows are one per recorded event, even where several labels share it', () => {
    const cov = coverageFor({}, 7, Date.now())
    const rows = coverageByEvent(cov)
    expect(rows.length).toBe(new Set(cov.map(c => c.event)).size)
    expect(rows.find(r => r.event === 'craft_quality')!.labels.length).toBeGreaterThan(3)
  })
})
