// lib/analytics/ingest.ts
//
// Pure validation for the analytics ingest route (app/api/v1/events/route.ts). Kept here so it can be
// tested without a database.
//
// WHAT IT ADDS (Admin Phase 2, journey intelligence):
//   eid   an id the browser gives each event. The same event sent twice (a network retry, a beacon plus a
//         fetch) carries the same eid, so reports count it once. Stored as props._eid.
//   seq   the browser's own per-session counter. Stored as props._seq. Together with the browser timestamp
//         it orders events reliably even when a batch is inserted in one statement. Stored as props._t.
//   a whitelist for the ACTION events the tracker derives from the app's own API calls (never from request
//         content). Those events may carry only: series, effect ids, a count, an HTTP status, and for craft_quality the
//         two fixed words generation (completed|incomplete) and quality (passed|failed|unavailable).
//
// PRIVACY: a client cannot smuggle content through the action events: every other key is dropped. Keys that
// start with "_" are reserved for the server and are removed from client props before ours are added.
//
// Nothing here changes what is stored for existing events except adding the three reserved keys.

export const ACTION_EVENTS = new Set<string>([
  'upload_start', 'upload_complete', 'suggestions_shown',
  'craft_start', 'craft_complete', 'craft_fail', 'craft_quality',
  'checkout_open', 'print_checkout_open',
  'gift_start', 'gift_resume', 'gift_effect', 'gift_preview', 'gift_generate', 'gift_accept', 'gift_cart', 'gift_checkout',
])

const GENERATION = new Set(['completed', 'incomplete'])
const QUALITY = new Set(['passed', 'failed', 'unavailable'])

const ID = /^[A-Za-z0-9_.:-]{1,64}$/
const EID = /^[A-Za-z0-9-]{8,64}$/
const DAY_MS = 24 * 60 * 60 * 1000

export function cleanActionProps(p: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (typeof p.series === 'string' && ID.test(p.series)) out.series = p.series
  if (Array.isArray(p.effects)) {
    const effects = p.effects.filter((x): x is string => typeof x === 'string' && ID.test(x)).slice(0, 12)
    if (effects.length) out.effects = effects
  }
  if (Number.isInteger(p.n) && (p.n as number) >= 0 && (p.n as number) <= 50) out.n = p.n
  if (Number.isInteger(p.status) && (p.status as number) >= 0 && (p.status as number) <= 599) out.status = p.status
  // The generation quality verdict: two fixed words each, nothing free-form.
  if (typeof p.generation === 'string' && GENERATION.has(p.generation)) out.generation = p.generation
  if (typeof p.quality === 'string' && QUALITY.has(p.quality)) out.quality = p.quality
  return out
}

export type OrderingFields = { eid?: unknown; seq?: unknown; ts?: unknown }

/** The props to store: the client's props (cleaned) plus the server-validated ordering and duplicate keys. */
export function storedProps(name: string, props: Record<string, unknown>, f: OrderingFields, now: number = Date.now()): Record<string, unknown> {
  const base = ACTION_EVENTS.has(name)
    ? cleanActionProps(props)
    : Object.fromEntries(Object.entries(props).filter(([k]) => !k.startsWith('_')))
  const out: Record<string, unknown> = { ...base }
  if (typeof f.eid === 'string' && EID.test(f.eid)) out._eid = f.eid
  if (Number.isInteger(f.seq) && (f.seq as number) >= 0 && (f.seq as number) < 1e9) out._seq = f.seq
  // The browser clock is advisory: accept it only when it is a plausible time (within a day of the server's).
  if (typeof f.ts === 'number' && Number.isFinite(f.ts) && Math.abs(f.ts - now) <= DAY_MS) out._t = Math.round(f.ts)
  return out
}
