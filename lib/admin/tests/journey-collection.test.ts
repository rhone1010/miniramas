import { describe, it, expect, vi, beforeEach } from 'vitest'
import vm from 'node:vm'
import fs from 'node:fs'
import path from 'node:path'

// The Supabase client is replaced: no network, no database.
const inserted = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>> }))
vi.mock('@/lib/supabase', () => ({
  supabaseAdmin: { from: () => ({ insert: async (rows: Array<Record<string, unknown>>) => { inserted.rows.push(...rows); return { error: null } } }) },
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 (iPhone) Mobile', 'x-vercel-ip-country': 'US' }) }))

import { POST as ingest } from '../../../app/api/v1/events/route'
import { storedProps, cleanActionProps, ACTION_EVENTS } from '../../analytics/ingest'
import { EVENT_NAMES } from '../../analytics/event-names'

const root = path.resolve(__dirname, '../../..')
const TRACKER = fs.readFileSync(path.join(root, 'public', 'track.optional.next.js'), 'utf8')

type Sent = Array<Record<string, any>>

/** Runs the REAL tracker in an isolated fake browser. Returns helpers to drive it and read what it would send. */
function browser(opts: { consent?: boolean; fetchImpl?: (url: string, init?: any) => Promise<any>; origin?: string; flag?: boolean } = {}) {
  const cookies = new Map<string, string>()
  const store = (m: Map<string, string>) => ({ getItem: (k: string) => (m.has(k) ? m.get(k)! : null), setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) })
  const session = new Map<string, string>(), local = new Map<string, string>()
  const listeners: Record<string, Array<() => void>> = {}
  const beacons: Sent = []
  const apiCalls: Array<{ url: string; init: any }> = []
  const origin = opts.origin ?? 'https://litenco.com'
  let t = 1_790_000_000_000
  const win: any = {
    LitenConsent: { allows: () => opts.consent !== false },
    addEventListener: (n: string, f: () => void) => { (listeners[n] ||= []).push(f) },
    crypto: { randomUUID: (() => { let i = 0; return () => `00000000-0000-4000-8000-${String(++i).padStart(12, '0')}` })() },
    LITEN_ACTION_CAPTURE: opts.flag,
  }
  win.fetch = async (url: any, init?: any) => { apiCalls.push({ url: String(url), init }); return (opts.fetchImpl ?? (async () => ({ status: 200 })))(String(url), init) }
  const baseFetch = win.fetch
  const sandbox: any = {
    window: win, URL, Blob, JSON, Date: class extends Date { static now() { return t } }, parseInt, Math, Object, Array, String, Number, console,
    encodeURIComponent, decodeURIComponent, URLSearchParams, setTimeout: () => 0, clearTimeout: () => {},
    sessionStorage: store(session), localStorage: store(local),
    location: { pathname: '/portraits.html', search: '', host: 'litenco.com', href: origin + '/portraits.html', protocol: 'https:', origin },
    navigator: { sendBeacon: (_u: string, blob: any) => { beacons.push({ blob }); return true } },
    document: {
      referrer: '', title: 'Portraits', visibilityState: 'visible',
      get cookie() { return [...cookies].map(([k, v]) => `${k}=${v}`).join('; ') },
      set cookie(v: string) { const [kv] = v.split(';'); const i = kv.indexOf('='); cookies.set(kv.slice(0, i).trim(), decodeURIComponent(kv.slice(i + 1))) },
      addEventListener: (n: string, f: () => void) => { (listeners[n] ||= []).push(f) },
    },
  }
  sandbox.window.document = sandbox.document; sandbox.window.location = sandbox.location
  Object.assign(sandbox, { crypto: win.crypto, fetch: undefined })
  vm.createContext(sandbox)
  vm.runInContext(TRACKER, sandbox)

  const flush = async () => {
    const before = beacons.length
    ;(listeners.pagehide || []).forEach(f => f())
    const out: Sent = []
    for (const b of beacons.slice(before)) out.push(...JSON.parse(await b.blob.text()).events)
    return out
  }
  return { ctx: sandbox, win, flush, apiCalls, baseFetch, setNow: (n: number) => { t = n }, session, cookies, call: (u: string, init?: any) => win.fetch(u, init) }
}

const gateBody = (o: Record<string, unknown>) => JSON.stringify({ count: 2, cost_per: 3, series: 'portraits', presets: ['oil', 'watercolor'], ...o })

describe('tracker: consent, identity, ordering', () => {
  it('does nothing and exposes no tracker without analytics consent', async () => {
    const b = browser({ consent: false })
    expect(b.win.track).toBeUndefined()
    expect(await b.flush()).toEqual([])
  })
  it('sends session_start and page_view, each with its own event id, an increasing sequence and a timestamp', async () => {
    const b = browser()
    const ev = await b.flush()
    expect(ev.map(e => e.name)).toEqual(['session_start', 'page_view'])
    expect(new Set(ev.map(e => e.eid)).size).toBe(2)
    expect(ev.map(e => e.seq)).toEqual([1, 2])
    expect(ev.every(e => typeof e.ts === 'number')).toBe(true)
    expect(ev[0].session_id).toBe(ev[1].session_id); expect(ev[0].anon_id).toBe(ev[1].anon_id)
  })
  it('numbers events across later calls in the same session, and restarts the numbering for a new session', async () => {
    const b = browser()
    await b.flush()
    b.win.track('nav_click', { target: '/x' }); b.win.track('series_view', { series: 'pets' })
    expect((await b.flush()).map(e => e.seq)).toEqual([3, 4])
    b.session.clear()                                  // a new tab or an idle session: sessionStorage is empty
    b.win.track('nav_click', {})
    const [e] = await b.flush()
    expect(e.seq).toBe(1)
  })
})

describe('tracker: action capture from the app\'s own API calls', () => {
  it('never alters the call: the original fetch gets the same arguments and its own promise comes back untouched', async () => {
    const sentinel = Promise.resolve({ status: 200, marker: 'original' })
    const b = browser({ fetchImpl: () => sentinel })
    const init = { method: 'POST', body: gateBody({}) }
    const p = b.call('/api/v1/credits/gate', init)
    expect(b.apiCalls.at(-1)).toEqual({ url: '/api/v1/credits/gate', init })
    expect(b.apiCalls.at(-1)!.init).toBe(init)
    expect(await p).toMatchObject({ marker: 'original' })
  })
  it('records a generation start with Series, effect ids and count, only when the credit gate accepts', async () => {
    const b = browser({ fetchImpl: async () => ({ status: 200 }) })
    await b.flush()
    await b.call('/api/v1/credits/gate', { method: 'POST', body: gateBody({}) })
    const [e] = await b.flush()
    expect(e).toMatchObject({ name: 'craft_start', series: 'portraits', props: { series: 'portraits', effects: ['oil', 'watercolor'], n: 2, status: 200 } })
    const refused = browser({ fetchImpl: async () => ({ status: 402 }) })
    await refused.flush()
    await refused.call('/api/v1/credits/gate', { method: 'POST', body: gateBody({}) })
    expect(await refused.flush()).toEqual([])
  })
  it('captures nothing from a request body except series, effect ids and count: no prompt, no image, no email', async () => {
    const b = browser()
    await b.flush()
    await b.call('/api/v1/credits/gate', { method: 'POST', body: gateBody({ prompt: 'a secret prompt', image_b64: 'AAAA', email: 'a@b.co', ref_id: 'r1', presets: ['oil', 5, null] }) })
    const [e] = await b.flush()
    expect(Object.keys(e.props).sort()).toEqual(['effects', 'n', 'series', 'status'])
    expect(e.props.effects).toEqual(['oil'])
    expect(JSON.stringify(e)).not.toMatch(/secret|AAAA|a@b\.co|r1/)
  })
  it('records upload start then completion, and a generation outcome from the HTTP status alone, without reading any body', async () => {
    let bodyReads = 0
    const res = (status: number) => ({ status, json: () => { bodyReads++; return {} }, text: () => { bodyReads++; return '' }, clone: () => { bodyReads++; return {} } })
    const b = browser({ fetchImpl: async (u) => res(u.endsWith('/generate') && b.flip ? 500 : 200) as any }) as any
    b.flip = false
    await b.flush()
    await b.call('/api/v1/pets/analyze', { method: 'POST', body: 'x'.repeat(50000) })
    await b.call('/api/v1/pets/generate', { method: 'POST', body: 'y'.repeat(50000) })
    b.flip = true
    await b.call('/api/v1/groups/generate', { method: 'POST', body: 'z' })
    const ev: Sent = await b.flush()
    expect(ev.map(e => e.name)).toEqual(['upload_start', 'upload_complete', 'craft_complete', 'craft_fail'])
    expect(ev.map(e => e.series)).toEqual(['pets', 'pets', 'pets', 'groups'])
    expect(ev[3].props.status).toBe(500)
    expect(bodyReads).toBe(0)
    expect(JSON.stringify(ev)).not.toMatch(/xxxx|yyyy/)
  })
  it('a network failure on generate is a recorded failure (status 0), and the app still receives its own rejection', async () => {
    const b = browser({ fetchImpl: () => Promise.reject(new Error('offline')) })
    await b.flush()
    await expect(b.call('/api/v1/portraits/generate', { method: 'POST', body: '{}' })).rejects.toThrow('offline')
    const [e] = await b.flush()
    expect(e).toMatchObject({ name: 'craft_fail', props: { status: 0, series: 'portraits' } })
  })
  it('records the Curator, checkout and print checkout', async () => {
    const b = browser()
    await b.flush()
    await b.call('/api/v1/portraits/curate-effects', { method: 'POST', body: '{}' })
    await b.call('/api/v1/checkout', { method: 'POST', body: '{}' })
    await b.call('/api/v1/print/checkout', { method: 'POST', body: '{}' })
    expect((await b.flush()).map(e => e.name)).toEqual(['suggestions_shown', 'checkout_open', 'print_checkout_open'])
  })
  it('ignores everything else: other endpoints, GETs, and any other origin', async () => {
    const b = browser()
    await b.flush()
    await b.call('/api/v1/credits/balance'); await b.call('/api/v1/auth/me', { method: 'POST' })
    await b.call('/api/v1/pets/generate')                                            // GET
    await b.call('https://evil.example/api/v1/credits/gate', { method: 'POST', body: gateBody({}) })
    await b.call('/api/v1/events', { method: 'POST', body: '{}' })                   // the tracker never watches itself
    expect(await b.flush()).toEqual([])
  })
  it('the off switch leaves fetch untouched', async () => {
    const b = browser({ flag: false })
    expect(b.win.fetch).toBe(b.baseFetch)
    await b.flush()
    await b.call('/api/v1/credits/gate', { method: 'POST', body: gateBody({}) })
    expect(await b.flush()).toEqual([])
  })
  it('wraps fetch once even if the script runs twice', async () => {
    const b = browser()
    const wrapped = b.win.fetch
    vm.runInContext(TRACKER, b.ctx)                    // a second run in the same page
    expect(b.win.fetch).toBe(wrapped)
    await b.flush()
    await b.call('/api/v1/credits/gate', { method: 'POST', body: gateBody({}) })
    expect((await b.flush()).filter(e => e.name === 'craft_start')).toHaveLength(1)   // one call, one event
  })
})

describe('ingest: validation and privacy', () => {
  const post = (events: unknown[]) => ingest(new Request('http://x/api/v1/events', { method: 'POST', body: JSON.stringify({ events }) }))
  const base = (name: string, extra: Record<string, unknown> = {}) => ({ name, anon_id: '00000000-0000-4000-8000-000000000001', session_id: '00000000-0000-4000-8000-000000000002', path: '/portraits.html', ...extra })
  beforeEach(() => { inserted.rows.length = 0 })

  it('knows the two new outcome events and every action the tracker can send', () => {
    for (const n of ['craft_complete', 'craft_fail', 'craft_start', 'upload_complete', 'suggestions_shown', 'checkout_open', 'print_checkout_open']) expect(EVENT_NAMES.has(n)).toBe(true)
    for (const n of ACTION_EVENTS) expect(EVENT_NAMES.has(n)).toBe(true)
  })
  it('stores the event id, sequence and a plausible browser time under reserved keys', async () => {
    const ts = Date.now() - 5000
    await post([base('page_view', { eid: 'abc-12345678', seq: 7, ts, props: { path: '/portraits.html', title: 'Portraits' } })])
    expect(inserted.rows[0].props).toEqual({ path: '/portraits.html', title: 'Portraits', _eid: 'abc-12345678', _seq: 7, _t: ts })
  })
  it('refuses a forged reserved key in client props, an implausible browser time and a malformed id', async () => {
    await post([base('page_view', { eid: 'bad id!', seq: -3, ts: Date.now() - 3 * 24 * 3600 * 1000, props: { _eid: 'forged-123456', _t: 1, _seq: 99, title: 'x' } })])
    expect(inserted.rows[0].props).toEqual({ title: 'x' })
  })
  it('action events keep only series, effect ids, a count and a status: nothing else can be smuggled in', async () => {
    await post([base('craft_start', { props: { series: 'pets', effects: ['oil', 'a b', 'x'.repeat(80), 3], n: 2, status: 200, prompt: 'secret prompt', image: 'AAAA', email: 'a@b.co', nested: { a: 1 } } })])
    expect(inserted.rows[0].props).toEqual({ series: 'pets', effects: ['oil'], n: 2, status: 200 })
  })
  it('drops unknown event names and still accepts the rest of a batch', async () => {
    const r = await (await post([base('definitely_not_an_event'), base('craft_complete', { props: { series: 'groups', status: 200 } })])).json()
    expect(r).toMatchObject({ ok: true, accepted: 1 }); expect(inserted.rows).toHaveLength(1); expect(inserted.rows[0].name).toBe('craft_complete')
  })
  it('the cleaning functions are pure and bounded', () => {
    expect(cleanActionProps({ effects: Array.from({ length: 40 }, (_, i) => `e${i}`) }).effects).toHaveLength(12)
    expect(cleanActionProps({ n: 999, status: 12345 })).toEqual({})
    expect(storedProps('page_view', { a: 1, _x: 2 }, {})).toEqual({ a: 1 })
  })
})
