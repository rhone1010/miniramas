// lib/admin/journey-layout.ts
//
// Pure layout for the Sankey-style flow. Numbers in, coordinates out: no DOM, no React, so it is tested directly.
//
// Rules (and what the tests hold it to):
//   - A node's height is proportional to its sessions, with one scale for the whole diagram, so a wide band
//     really is a heavily travelled step wherever it sits.
//   - A link's stroke width uses the same scale: the widest band is the busiest route.
//   - Each node bar splits into the part that CONTINUES (outgoing links attach here) and the part that LEFT at
//     that step (the exit segment). In the last visible column, what goes on beyond it is shown separately.
//   - Columns show at most MAX_PER_COLUMN steps; the rest are folded into one "Other steps" node so nothing is
//     dropped from the totals.
//   - Link intensity is its share of the busiest link (0..1), used for colour.

import type { JourneyTree, JNode, JLink } from './journey-types'

export const MAX_PER_COLUMN = 8
export const OTHER = 'Other steps'

export type LNode = {
  key: string; pos: number; label: string; sessions: number; visitors: number; page_views: number
  x: number; y: number; w: number; h: number
  exitH: number; beyondH: number
  exits: number; beyond: number
  pct: number
}
export type LLink = { key: string; from: string; to: string; sessions: number; d: string; width: number; intensity: number; pct: number }
export type Layout = { width: number; height: number; scale: number; columns: number; nodes: LNode[]; links: LLink[] }

export type LayoutOptions = { depth: number; width: number; height: number; nodeWidth?: number; gap?: number; pad?: { top: number; bottom: number; left: number; right: number } }

export const nodeKey = (pos: number, label: string) => `${pos}\u0000${label}`

export function layoutJourney(tree: JourneyTree, o: LayoutOptions): Layout {
  const depth = Math.max(1, Math.min(5, Math.floor(o.depth)))
  const nodeW = o.nodeWidth ?? 14, gap = o.gap ?? 10
  const pad = o.pad ?? { top: 28, bottom: 12, left: 8, right: 8 }
  const total = Math.max(1, tree.meta.sessions)

  // 1. visible nodes per column, folding the tail into "Other steps"
  const byPos = new Map<number, JNode[]>()
  for (const n of tree.nodes) if (n.pos <= depth) { if (!byPos.has(n.pos)) byPos.set(n.pos, []); byPos.get(n.pos)!.push(n) }
  const bucket = new Map<string, string>()                      // original key -> shown key
  const shown: Array<JNode & { key: string }> = []
  for (let pos = 1; pos <= depth; pos++) {
    const col = (byPos.get(pos) ?? []).slice().sort((a, b) => b.sessions - a.sessions || a.label.localeCompare(b.label))
    const keep = col.length > MAX_PER_COLUMN ? col.slice(0, MAX_PER_COLUMN - 1) : col
    for (const n of keep) { const k = nodeKey(pos, n.label); bucket.set(k, k); shown.push({ ...n, key: k }) }
    const rest = col.slice(keep.length)
    if (rest.length) {
      const k = nodeKey(pos, OTHER)
      for (const n of rest) bucket.set(nodeKey(pos, n.label), k)
      shown.push({
        pos, label: OTHER, key: k,
        sessions: rest.reduce((s, n) => s + n.sessions, 0), visitors: rest.reduce((s, n) => s + n.visitors, 0), page_views: rest.reduce((s, n) => s + n.page_views, 0),
      })
    }
  }

  // 2. exits per shown node; in the last visible column the rest of its sessions go on beyond what is shown
  const exitsOf = new Map<string, number>(), beyondOf = new Map<string, number>()
  for (const e of tree.exits) if (e.pos <= depth) { const k = bucket.get(nodeKey(e.pos, e.label)); if (k) exitsOf.set(k, (exitsOf.get(k) ?? 0) + e.sessions) }
  for (const n of shown) if (n.pos === depth) beyondOf.set(n.key, Math.max(0, n.sessions - (exitsOf.get(n.key) ?? 0)))

  // 3. one scale for everything
  const cols = Array.from({ length: depth }, (_, i) => shown.filter(n => n.pos === i + 1))
  const innerH = o.height - pad.top - pad.bottom
  const fits = cols.filter(c => c.length).map(c => (innerH - gap * (c.length - 1)) / c.reduce((s, n) => s + n.sessions, 0))
  const k = fits.length ? Math.max(0, Math.min(...fits)) : 0

  const colW = depth > 1 ? (o.width - pad.left - pad.right - nodeW) / (depth - 1) : 0
  const nodes: LNode[] = []
  for (let i = 0; i < depth; i++) {
    let y = pad.top
    for (const n of cols[i]) {
      const exits = exitsOf.get(n.key) ?? 0, beyond = beyondOf.get(n.key) ?? 0
      nodes.push({
        key: n.key, pos: n.pos, label: n.label, sessions: n.sessions, visitors: n.visitors, page_views: n.page_views,
        x: pad.left + i * colW, y, w: nodeW, h: n.sessions * k, exitH: exits * k, beyondH: beyond * k, exits, beyond, pct: n.sessions / total,
      })
      y += n.sessions * k + gap
    }
  }
  const at = new Map(nodes.map(n => [n.key, n]))

  // 4. links between adjacent visible columns, merged where "Other" absorbed several
  const merged = new Map<string, { from: string; to: string; sessions: number }>()
  for (const l of tree.links as JLink[]) {
    if (l.from_pos + 1 > depth) continue
    const from = bucket.get(nodeKey(l.from_pos, l.from_label)), to = bucket.get(nodeKey(l.from_pos + 1, l.to_label))
    if (!from || !to) continue
    const key = `${from}\u0001${to}`
    const m = merged.get(key) ?? { from, to, sessions: 0 }
    m.sessions += l.sessions; merged.set(key, m)
  }
  const list = [...merged.values()].sort((a, b) => b.sessions - a.sessions)
  const maxLink = Math.max(1, ...list.map(l => l.sessions))

  // Stack outgoing links down each source (ordered by target position) and incoming links down each target (by source position).
  const outOff = new Map<string, number>(), inOff = new Map<string, number>(), srcY = new Map<string, number>()
  for (const l of [...list].sort((a, b) => at.get(a.to)!.y - at.get(b.to)!.y)) {
    const s = at.get(l.from)!, off = outOff.get(l.from) ?? 0
    srcY.set(`${l.from}\u0001${l.to}`, s.y + off + (l.sessions * k) / 2)
    outOff.set(l.from, off + l.sessions * k)
  }
  const links: LLink[] = []
  for (const l of [...list].sort((a, b) => at.get(a.from)!.y - at.get(b.from)!.y)) {
    const t = at.get(l.to)!, s = at.get(l.from)!, off = inOff.get(l.to) ?? 0
    const y1 = t.y + off + (l.sessions * k) / 2
    inOff.set(l.to, off + l.sessions * k)
    const y0 = srcY.get(`${l.from}\u0001${l.to}`)!
    const x0 = s.x + s.w, x1 = t.x, xm = (x0 + x1) / 2
    links.push({
      key: `${l.from}\u0001${l.to}`, from: l.from, to: l.to, sessions: l.sessions, width: l.sessions * k,
      d: `M${x0.toFixed(1)},${y0.toFixed(1)}C${xm.toFixed(1)},${y0.toFixed(1)} ${xm.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`,
      intensity: l.sessions / maxLink, pct: l.sessions / total,
    })
  }
  return { width: o.width, height: o.height, scale: k, columns: depth, nodes, links }
}
