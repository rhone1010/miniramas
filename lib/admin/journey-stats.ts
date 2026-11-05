// lib/admin/journey-stats.ts
//
// Pure helpers for the Journey explorer: percentages, funnel arithmetic, the path tree, selection, and the
// "what was actually recorded, and since when" labelling. No React, no database. Tested directly.

import type { JourneyTable, JourneyConstraint, JPath, JourneyTree } from './journey-types'
import { nodeKey, OTHER } from './journey-layout'

/** Percentage with one decimal, or null when there is nothing to divide by. */
export const pctOf = (n: number, d: number): number | null => (d > 0 ? Math.round((1000 * n) / d) / 10 : null)
export const fmtPct = (v: number | null) => (v === null ? '—' : `${v}%`)

// ── milestones ──────────────────────────────────────────────

export type FunnelRow = { stage: string; reached: number; ofAll: number | null }

/**
 * `reached` is the number of sessions that reached the milestone AT ANY POINT. Order is not enforced (a visitor can
 * start a generation without the Curator), so this is NOT a sequential funnel and shows no step conversion: dividing
 * one milestone by the previous one can exceed 100%. True step-to-step conversion is nextSteps() below.
 */
export function funnelRows(funnel: JourneyTable['funnel']): FunnelRow[] {
  const rows = funnel.slice().sort((a, b) => a.ord - b.ord)
  const landed = rows[0]?.reached ?? 0
  return rows.map(r => ({ stage: r.stage, reached: r.reached, ofAll: pctOf(r.reached, landed) }))
}

// ── step to step ────────────────────────────────────────────

export type NextRow = { label: string; sessions: number; pct: number | null }
export type NextSteps = {
  /** What the numbers are a share of. */
  basis: 'entry' | 'path' | 'step' | 'none'
  /** Human wording for the heading, e.g. "After /portraits.html → Photo uploaded". */
  from: string
  base: number
  rows: NextRow[]
  /** Sessions that left the site at this point (no further step). null when it cannot be known (deepest level). */
  exited: { sessions: number; pct: number | null } | null
}

const isPrefix = (cs: JourneyConstraint[]) => cs.length > 0 && cs.every((c, i) => c.pos === i + 1)
const SEP = '\u0001'

/**
 * Where do sessions go from the selected point? This is the real step-to-step conversion and drop-off.
 *   no selection      the entry steps (where visitors come in)
 *   a path (1..k)     from the exact path: its next steps and how many left here, from the recorded path counts
 *   any other point   from that step overall (its outgoing links and exits), whatever came before it
 */
export function nextSteps(tree: JourneyTree, where: JourneyConstraint[]): NextSteps {
  const total = tree.meta.sessions
  const maxDepth = tree.depth ?? 5
  if (where.length === 0) {
    const rows = tree.nodes.filter(n => n.pos === 1).map(n => ({ label: n.label, sessions: n.sessions, pct: pctOf(n.sessions, total) })).sort((a, b) => b.sessions - a.sessions)
    return { basis: 'entry', from: 'Where visitors enter', base: total, rows, exited: null }
  }
  if (isPrefix(where)) {
    const steps = where.map(c => c.label)
    const key = steps.join(SEP)
    const here = tree.paths.find(p => p.steps.join(SEP) === key)
    if (!here) return { basis: 'none', from: steps.join(' → '), base: 0, rows: [], exited: null }
    const rows = tree.paths.filter(p => p.steps.length === steps.length + 1 && p.steps.slice(0, -1).join(SEP) === key)
      .map(p => ({ label: p.steps[p.steps.length - 1], sessions: p.sessions, pct: pctOf(p.sessions, here.sessions) })).sort((a, b) => b.sessions - a.sessions)
    const deepest = steps.length >= maxDepth
    return { basis: 'path', from: `After ${steps.join(' → ')}`, base: here.sessions, rows: deepest ? [] : rows, exited: deepest ? null : { sessions: here.ended, pct: pctOf(here.ended, here.sessions) } }
  }
  const last = where[where.length - 1]
  const node = tree.nodes.find(n => n.pos === last.pos && n.label === last.label)
  if (!node) return { basis: 'none', from: last.label, base: 0, rows: [], exited: null }
  const rows = tree.links.filter(l => l.from_pos === last.pos && l.from_label === last.label)
    .map(l => ({ label: l.to_label, sessions: l.sessions, pct: pctOf(l.sessions, node.sessions) })).sort((a, b) => b.sessions - a.sessions)
  const ex = tree.exits.find(e => e.pos === last.pos && e.label === last.label)?.sessions ?? 0
  const deepest = last.pos >= maxDepth
  return { basis: 'step', from: `After ${last.label} (step ${last.pos}, whatever came before)`, base: node.sessions, rows: deepest ? [] : rows, exited: deepest ? null : { sessions: ex, pct: pctOf(ex, node.sessions) } }
}

// ── path tree ───────────────────────────────────────────────

export type PathNode = { steps: string[]; label: string; sessions: number; visitors: number; ended: number; children: PathNode[] }

/** Builds the tree from prefix counts (panel_journey().paths), limited to `depth` levels. Children ordered by sessions. */
export function buildPathTree(paths: JPath[], depth: number): PathNode[] {
  const byKey = new Map<string, PathNode>()
  const keyOf = (steps: string[]) => steps.join('\u0001')
  const usable = paths.filter(p => p.steps.length >= 1 && p.steps.length <= depth).sort((a, b) => a.steps.length - b.steps.length)
  const roots: PathNode[] = []
  for (const p of usable) {
    const node: PathNode = { steps: p.steps, label: p.steps[p.steps.length - 1], sessions: p.sessions, visitors: p.visitors, ended: p.ended, children: [] }
    byKey.set(keyOf(p.steps), node)
    if (p.steps.length === 1) roots.push(node)
    else byKey.get(keyOf(p.steps.slice(0, -1)))?.children.push(node)
  }
  const sort = (ns: PathNode[]) => { ns.sort((a, b) => b.sessions - a.sessions || a.label.localeCompare(b.label)); ns.forEach(n => sort(n.children)) }
  sort(roots)
  return roots
}

// ── selection ───────────────────────────────────────────────

export const constraintsFromPath = (steps: string[]): JourneyConstraint[] => steps.slice(0, 5).map((label, i) => ({ pos: i + 1, label }))
export const constraintsFromNode = (pos: number, label: string): JourneyConstraint[] => (label === OTHER ? [] : [{ pos, label }])
export function constraintsFromLink(fromKey: string, toKey: string): JourneyConstraint[] {
  const split = (k: string) => { const [p, ...rest] = k.split('\u0000'); return { pos: Number(p), label: rest.join('\u0000') } }
  const a = split(fromKey), b = split(toKey)
  return a.label === OTHER || b.label === OTHER ? [] : [a, b]
}
export const sameConstraints = (a: JourneyConstraint[], b: JourneyConstraint[]) =>
  a.length === b.length && a.every((c, i) => c.pos === b[i].pos && c.label === b[i].label)
export const constraintLabel = (cs: JourneyConstraint[]) => cs.map(c => c.label).join(' → ')

/** Does a node or link belong to the current selection? With no selection everything does. */
export function inSelection(cs: JourneyConstraint[], pos: number, label: string): boolean {
  if (!cs.length) return true
  return cs.some(c => c.pos === pos && c.label === label)
}

// ── what was recorded, and since when ───────────────────────

/** The recorded event behind each journey step label. */
export const EVENT_FOR_STEP: Record<string, string> = {
  'Photo uploaded': 'upload_complete', 'Curator': 'suggestions_shown',
  'Generation started': 'craft_start',
  // The request, the generation and the quality are three different things (see the definitions on the page).
  'Request succeeded': 'craft_complete', 'Request failed': 'craft_fail',
  'Generation completed': 'craft_quality', 'Quality passed': 'craft_quality', 'Quality failed': 'craft_quality',
  'Quality unavailable': 'craft_quality', 'Generation not completed': 'craft_quality',
  'Checkout opened': 'checkout_open', 'Print checkout opened': 'print_checkout_open', 'Purchase': 'purchase_complete',
  'Gift started': 'gift_start', 'Gift resumed': 'gift_resume', 'Gift effect chosen': 'gift_effect', 'Gift previews requested': 'gift_preview',
  'Gift product requested': 'gift_generate', 'Gift result accepted': 'gift_accept', 'Gift added to cart': 'gift_cart', 'Gift checkout opened': 'gift_checkout',
}

export type Coverage = { label: string; event: string; state: 'full' | 'partial' | 'never'; since: string | null }

/**
 * Is each step's data complete for the selected window? The window starts `days` before `now`.
 *   never    the event has never been recorded (no tracking, or none happened): show "not recorded", never "0".
 *   partial  it was first recorded INSIDE the window: earlier days are unavailable, not zero.
 *   full     recorded since before the window began.
 * Page views are tracked from `page_view`'s first appearance.
 */
export function coverageFor(firstSeen: Record<string, { first: string; events: number }>, days: number, now: number): Coverage[] {
  const start = now - days * 24 * 3600 * 1000
  const items: Array<[string, string]> = [['Page views', 'page_view'], ...Object.entries(EVENT_FOR_STEP)]
  return items.map(([label, event]) => {
    const f = firstSeen[event]
    if (!f || !f.events) return { label, event, state: 'never' as const, since: null }
    return { label, event, state: Date.parse(f.first) > start ? ('partial' as const) : ('full' as const), since: f.first }
  })
}

/** One row per recorded EVENT (several step labels can share one), for the "what has been recorded" table. */
export function coverageByEvent(cov: Coverage[]): Array<{ event: string; labels: string[]; state: Coverage['state']; since: string | null }> {
  const by = new Map<string, { event: string; labels: string[]; state: Coverage['state']; since: string | null }>()
  for (const c of cov) { const e = by.get(c.event); if (e) e.labels.push(c.label); else by.set(c.event, { event: c.event, labels: [c.label], state: c.state, since: c.since }) }
  return [...by.values()]
}

/** Same, for the whole tracking start. */
export function trackingNote(tree: JourneyTree | null, days: number, now: number): string | null {
  const since = tree?.coverage.tracking_since
  if (!since) return null
  const start = now - days * 24 * 3600 * 1000
  return Date.parse(since) > start ? `Tracking began ${since.slice(0, 10)}; earlier days in this range have no data (unavailable, not zero).` : null
}

export const stepIsAction = (label: string) => !label.startsWith('/')
