// Test helper: runs the REAL public/track.optional.next.js in an isolated fake browser (vm), with no network and no real DOM.
// Storage can be shared between runs so "a second page load in the same tab" and "a new tab" can be simulated exactly.

import vm from 'node:vm'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(__dirname, '../../../..')
export const TRACKER = fs.readFileSync(path.join(root, 'public', 'track.optional.next.js'), 'utf8')
export const CONSENT = fs.readFileSync(path.join(root, 'public', 'site-consent.next.js'), 'utf8')

export type Sent = Array<Record<string, any>>

export type BrowserOpts = {
  consent?: boolean
  fetchImpl?: (url: string, init?: any) => Promise<any>
  origin?: string
  flag?: boolean
  /** Share these between browsers to simulate the same visitor (cookies), the same tab (session) or the same device (local). */
  cookies?: Map<string, string>
  session?: Map<string, string>
  local?: Map<string, string>
  pathname?: string
  startAt?: number
}

export function browser(opts: BrowserOpts = {}) {
  const cookies = opts.cookies ?? new Map<string, string>()
  const store = (m: Map<string, string>) => ({ getItem: (k: string) => (m.has(k) ? m.get(k)! : null), setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) })
  const session = opts.session ?? new Map<string, string>(), local = opts.local ?? new Map<string, string>()
  const listeners: Record<string, Array<() => void>> = {}
  const beacons: Sent = []
  const apiCalls: Array<{ url: string; init: any }> = []
  const origin = opts.origin ?? 'https://litenco.com'
  const pathname = opts.pathname ?? '/portraits.html'
  let t = opts.startAt ?? 1_790_000_000_000
  let uuidN = 0
  const win: any = {
    LitenConsent: { allows: () => opts.consent !== false },
    addEventListener: (n: string, f: () => void) => { (listeners[n] ||= []).push(f) },
    crypto: { randomUUID: () => `00000000-0000-4000-8000-${String(++uuidN + (opts.startAt ? 500 : 0)).padStart(12, '0')}` },
    LITEN_ACTION_CAPTURE: opts.flag,
  }
  win.fetch = async (url: any, init?: any) => { apiCalls.push({ url: String(url), init }); return (opts.fetchImpl ?? (async () => ({ status: 200 })))(String(url), init) }
  const baseFetch = win.fetch
  const sandbox: any = {
    window: win, URL, Blob, JSON, Date: class extends Date { static now() { return t } }, parseInt, Math, Object, Array, String, Number, console,
    encodeURIComponent, decodeURIComponent, URLSearchParams, setTimeout: () => 0, clearTimeout: () => {},
    sessionStorage: store(session), localStorage: store(local),
    location: { pathname, search: '', host: new URL(origin).host, href: origin + pathname, protocol: 'https:', origin },
    navigator: { sendBeacon: (_u: string, blob: any) => { beacons.push({ blob }); return true } },
    document: {
      referrer: '', title: 'Page', visibilityState: 'visible',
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
  return { ctx: sandbox, win, flush, apiCalls, baseFetch, cookies, session, local, advance: (ms: number) => { t += ms }, call: (u: string, init?: any) => win.fetch(u, init) }
}

/** A fake fetch Response: status, optional headers, optional JSON body. Records whether the ORIGINAL body was ever read. */
export function fakeResponse(status: number, headers: Record<string, string> = {}, body?: unknown) {
  const res: any = {
    status, ok: status >= 200 && status < 300, originalBodyReads: 0, cloneReads: 0,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: async () => { res.originalBodyReads++; return body },
    text: async () => { res.originalBodyReads++; return JSON.stringify(body) },
    clone: () => ({ json: async () => { res.cloneReads++; return body } }),
  }
  return res
}
