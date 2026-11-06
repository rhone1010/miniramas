'use client'

// app/admin/journey-explorer.tsx
//
// Admin Phase 2: Visitor journeys, in the Marketing tab. A Sankey-style flow (and a path tree for narrow
// screens) of how visitors enter and move through LITEN, with a behavioural table directly beneath it that
// follows whatever is selected.
//
// Everything shown is what the tracker recorded (events table). Three different things are never mixed:
//   VISITORS     one browser, counted once          (anon_id)
//   SESSIONS     one visit, 30 minutes idle         (session_id)
//   PAGE VIEWS   every page load, repeats included  (page_view events)
// Only visitors who accepted analytics cookies are counted. Source is first-touch. Where an event has never
// been recorded, or was only recorded from a date inside the range, the page says so instead of showing 0.
//
// The data comes from /api/admin/journeys (Admin session required). This file never touches the database.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { JourneyFilters, JourneyConstraint, JourneyResponse, JourneyTree, JourneyTable } from '@/lib/admin/journey-types'
import { DEFAULT_FILTERS } from '@/lib/admin/journey-types'
import { journeyQueryString } from '@/lib/admin/journey-params'
import { layoutJourney, nodeKey, OTHER, type LNode, type LLink } from '@/lib/admin/journey-layout'
import {
  pctOf, fmtPct, funnelRows, nextSteps, buildPathTree, constraintsFromPath, constraintsFromNode, constraintsFromLink,
  sameConstraints, constraintLabel, inSelection, coverageFor, coverageByEvent, trackingNote, type PathNode,
} from '@/lib/admin/journey-stats'
import { num } from '@/lib/admin/format'

type LoadState = 'loading' | 'ok' | 'not_installed' | 'error' | 'unauthorized'

const W = 920, H = 430
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const seriesName = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/* ══════════ stateful wrapper ══════════ */

export default function JourneyExplorer() {
  const [filters, setFilters] = useState<JourneyFilters>(DEFAULT_FILTERS)
  const [depth, setDepth] = useState(3)
  const [where, setWhere] = useState<JourneyConstraint[]>([])
  const [tree, setTree] = useState<JourneyTree | null>(null)
  const [table, setTable] = useState<JourneyTable | null>(null)
  const [state, setState] = useState<LoadState>('loading')
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<'flow' | 'tree'>('flow')
  const treeFor = useRef('')

  useEffect(() => { if (typeof window !== 'undefined' && window.innerWidth < 700) setView('tree') }, [])

  const filtersKey = journeyQueryString(filters, [])
  const whereKey = JSON.stringify(where)

  useEffect(() => {
    const ctrl = new AbortController()
    const needTree = treeFor.current !== filtersKey
    setBusy(true)
    fetch('/api/admin/journeys?' + journeyQueryString(filters, where, needTree ? 'both' : 'table'), { signal: ctrl.signal, cache: 'no-store' })
      .then(async res => {
        if (res.status === 401) { setState('unauthorized'); return }
        if (!res.ok) { setState('error'); return }
        const j = (await res.json()) as JourneyResponse
        if (j.state !== 'ok') { setState(j.state); setTree(null); setTable(null); treeFor.current = ''; return }
        if (j.tree) { setTree(j.tree); treeFor.current = filtersKey }
        setTable(j.table)
        setState('ok')
      })
      .catch(err => { if ((err as Error)?.name !== 'AbortError') setState('error') })
      .finally(() => { if (!ctrl.signal.aborted) setBusy(false) })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey, whereKey])

  const setFilter = useCallback(<K extends keyof JourneyFilters>(k: K, v: JourneyFilters[K]) => {
    setWhere([])                       // a different population makes the old selection meaningless
    setFilters(f => ({ ...f, [k]: v }))
  }, [])

  return (
    <JourneyView
      filters={filters} onFilter={setFilter}
      depth={depth} onDepth={setDepth}
      where={where} onWhere={setWhere}
      tree={tree} table={table} state={state} busy={busy}
      view={view} onView={setView}
    />
  )
}

/* ══════════ presentational view ══════════ */

export type JourneyViewProps = {
  filters: JourneyFilters; onFilter: <K extends keyof JourneyFilters>(k: K, v: JourneyFilters[K]) => void
  depth: number; onDepth: (n: number) => void
  where: JourneyConstraint[]; onWhere: (c: JourneyConstraint[]) => void
  tree: JourneyTree | null; table: JourneyTable | null
  state: LoadState; busy: boolean
  view: 'flow' | 'tree'; onView: (v: 'flow' | 'tree') => void
  now?: number
}

export function JourneyView(p: JourneyViewProps) {
  const { filters, tree, table, state, where } = p
  const now = p.now ?? Date.now()
  const toggle = (cs: JourneyConstraint[]) => p.onWhere(cs.length === 0 || sameConstraints(cs, where) ? [] : cs)

  return (
    <section className="jx" aria-label="Visitor journeys">
      <style>{CSS}</style>
      <div className="panelhead"><h2>Visitor journeys</h2><span className="readonly">{p.busy ? 'Updating…' : 'Recorded'}</span></div>

      <div className="jx-filters" role="group" aria-label="Filters">
        <Select label="Date range" value={String(filters.days)} onChange={v => p.onFilter('days', Number(v) as JourneyFilters['days'])}
          options={[['1', 'Last 24 hours'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months']]} />
        <Select label="Device" value={filters.device} onChange={v => p.onFilter('device', v as JourneyFilters['device'])}
          options={[['all', 'All devices'], ['mobile', 'Mobile'], ['desktop', 'Desktop'], ['tablet', 'Tablet']]} />
        <Select label="Series" value={filters.series} onChange={v => p.onFilter('series', v as JourneyFilters['series'])}
          options={[['all', 'All Series'], ['portraits', 'Portraits'], ['pets', 'Pets'], ['groups', 'Groups'], ['wallpapers', 'Wallpapers']]} />
        <Select label="Traffic source (first touch)" value={filters.source} onChange={v => p.onFilter('source', v)}
          options={[['all', 'All sources'], ...((tree?.sources ?? []).map(s => [s.source, `${s.source} (${num(s.sessions)})`] as [string, string]))]} />
      </div>

      {state === 'loading' && <div className="panel"><div className="empty">Loading journeys…</div></div>}
      {state === 'unauthorized' && <div className="panel"><div className="empty">Your Admin session has ended. Sign in again.</div></div>}
      {state === 'error' && <div className="panel"><div className="empty">Journeys could not be loaded right now. The rest of the panel is unaffected.</div></div>}
      {state === 'not_installed' && (
        <div className="panel"><div className="empty">
          Not installed yet. This section turns on when migration 065 is applied; nothing else is affected.
        </div></div>
      )}

      {state === 'ok' && tree && table && (
        <>
          <Summary tree={tree} table={table} filtered={where.length > 0} />
          {trackingNote(tree, filters.days, now) && <div className="note"><span className="gold-rule" /><span>{trackingNote(tree, filters.days, now)}</span></div>}

          <div className="panel jx-flow">
            <div className="jx-bar">
              <div className="jx-seg" role="group" aria-label="View">
                <button className={p.view === 'flow' ? 'on' : ''} onClick={() => p.onView('flow')} aria-pressed={p.view === 'flow'}>Flow</button>
                <button className={p.view === 'tree' ? 'on' : ''} onClick={() => p.onView('tree')} aria-pressed={p.view === 'tree'}>Path list</button>
              </div>
              <div className="jx-levels">
                <button onClick={() => p.onDepth(Math.max(1, p.depth - 1))} disabled={p.depth <= 1} aria-label="Show fewer steps">−</button>
                <span>{p.depth} {p.depth === 1 ? 'step' : 'steps'} shown</span>
                <button onClick={() => p.onDepth(Math.min(5, p.depth + 1))} disabled={p.depth >= 5} aria-label="Show the next step">Show next step +</button>
              </div>
              {where.length > 0 && (
                <div className="jx-chip">
                  <span>Selected: {constraintLabel(where)}</span>
                  <button onClick={() => p.onWhere([])} aria-label="Clear selection">Clear</button>
                </div>
              )}
            </div>
            {tree.meta.sessions === 0
              ? <div className="empty">No journeys recorded for these filters in this range.</div>
              : p.view === 'flow'
                ? <Flow tree={tree} depth={p.depth} where={where} onSelect={toggle} />
                : <PathList tree={tree} depth={p.depth} where={where} onSelect={toggle} />}
            <div className="jx-legend">
              <span><i className="lg flow" /> Band width and colour = how many sessions took that route</span>
              <span><i className="lg exit" /> Left the site at this step</span>
              <span><i className="lg beyond" /> Continued past the steps shown</span>
              <span>Select a step or route to filter the table below.</span>
            </div>
          </div>

          <Behavior table={table} tree={tree} where={where} onSelect={toggle} filters={filters} now={now} />
        </>
      )}
    </section>
  )
}

/* ══════════ pieces ══════════ */

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]> }) {
  return (
    <label className="jx-sel">
      <span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return <div className="card"><h3>{label} <span className="tag recorded">Recorded</span></h3><div className="stat">{value}</div><div className="sublabel">{sub}</div></div>
}

function Summary({ tree, table, filtered }: { tree: JourneyTree; table: JourneyTable; filtered: boolean }) {
  const t = table.totals
  return (
    <>
      <div className="grid g4">
        <Stat label="Unique visitors" value={num(t.visitors)} sub={`each browser counted once · ${num(t.returning_visitors)} returning`} />
        <Stat label="Sessions" value={num(t.sessions)} sub={`${filtered ? 'in the selected journey' : 'visits'} · 30 minutes idle ends one`} />
        <Stat label="Page views" value={num(t.page_views)} sub="every page load, repeats included" />
        <Stat label="Left after one step" value={fmtPct(pctOf(t.bounced, t.sessions))} sub={`${num(t.bounced)} of ${num(t.sessions)} sessions · avg ${t.avg_steps ?? '—'} steps`} />
      </div>
      <div className="sublabel jx-fine">Counts visitors who accepted analytics cookies only. {filtered ? `Sessions overall in this range: ${num(tree.meta.sessions)}.` : ''}</div>
    </>
  )
}

/* ── Sankey ── */

function Flow({ tree, depth, where, onSelect }: { tree: JourneyTree; depth: number; where: JourneyConstraint[]; onSelect: (c: JourneyConstraint[]) => void }) {
  const layout = useMemo(() => layoutJourney(tree, { depth, width: W, height: H, pad: { top: 34, bottom: 14, left: 8, right: 190 } }), [tree, depth])
  const nodeOf = new Map(layout.nodes.map(n => [n.key, n]))
  const act = (e: React.KeyboardEvent, f: () => void) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f() } }
  const linkSelected = (l: LLink) => { const cs = constraintsFromLink(l.from, l.to); return cs.length > 0 && sameConstraints(cs, where) }
  return (
    <div className="jx-scroll">
      <svg className="jx-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Flow of visitor journeys, left to right by step">
        <defs>
          <pattern id="jx-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="var(--oxblood)" /><line x1="0" y1="0" x2="0" y2="5" stroke="#f3ecdd" strokeWidth="1.2" /></pattern>
        </defs>
        {Array.from({ length: layout.columns }, (_, i) => {
          const x = layout.nodes.find(n => n.pos === i + 1)?.x ?? 8 + i * ((W - 8 - 190 - 14) / Math.max(1, layout.columns - 1))
          return <text key={i} x={x} y={16} className="jx-colhead">{i === 0 ? 'Entry' : `Step ${i + 1}`}</text>
        })}
        <g>
          {layout.links.map(l => {
            const cs = constraintsFromLink(l.from, l.to)
            const sel = where.length === 0 || linkSelected(l) || (where.length === 1 && cs.some(c => c.pos === where[0].pos && c.label === where[0].label))
            const a = nodeOf.get(l.from)!, b = nodeOf.get(l.to)!
            return (
              <path key={l.key} d={l.d} fill="none" className={`jx-link${linkSelected(l) ? ' sel' : ''}`}
                style={{ strokeWidth: Math.max(l.width, 1.2), strokeOpacity: sel ? 0.2 + 0.6 * l.intensity : 0.07 }}
                tabIndex={cs.length ? 0 : -1} role={cs.length ? 'button' : undefined}
                aria-label={`${a.label} to ${b.label}: ${num(l.sessions)} sessions, ${fmtPct(pctOf(l.sessions, tree.meta.sessions))} of all`}
                onClick={() => cs.length && onSelect(cs)} onKeyDown={e => cs.length && act(e, () => onSelect(cs))}>
                <title>{`${a.label} → ${b.label}\n${num(l.sessions)} sessions · ${fmtPct(pctOf(l.sessions, tree.meta.sessions))} of all sessions`}</title>
              </path>
            )
          })}
        </g>
        <g>
          {layout.nodes.map(n => <NodeBar key={n.key} n={n} total={tree.meta.sessions} dim={!inSelection(where, n.pos, n.label)}
            onSelect={() => { const cs = constraintsFromNode(n.pos, n.label); if (cs.length) onSelect(cs) }} act={act} last={n.pos === layout.columns} />)}
        </g>
      </svg>
    </div>
  )
}

function NodeBar({ n, total, dim, onSelect, act, last }: { n: LNode; total: number; dim: boolean; onSelect: () => void; act: (e: React.KeyboardEvent, f: () => void) => void; last: boolean }) {
  const selectable = n.label !== OTHER
  const h = Math.max(n.h, 1.5)
  const tip = `${n.label}\n${num(n.sessions)} sessions · ${num(n.visitors)} visitors · ${num(n.page_views)} page views\n${fmtPct(pctOf(n.sessions, total))} of all sessions\n${num(n.exits)} left the site here${n.beyond ? ` · ${num(n.beyond)} continued past the steps shown` : ''}`
  return (
    <g className={`jx-node${dim ? ' dim' : ''}${selectable ? '' : ' static'}`} tabIndex={selectable ? 0 : -1} role={selectable ? 'button' : undefined}
       aria-label={`${n.label}: ${num(n.sessions)} sessions, ${fmtPct(pctOf(n.sessions, total))} of all, ${num(n.exits)} left here`}
       onClick={onSelect} onKeyDown={e => act(e, onSelect)}>
      <title>{tip}</title>
      <rect x={n.x} y={n.y} width={n.w} height={h} className={last && n.beyond ? 'jx-beyond' : 'jx-bar-main'} />
      {n.exitH > 0 && <rect x={n.x} y={n.y + h - Math.max(n.exitH, 1)} width={n.w} height={Math.max(n.exitH, 1)} fill="url(#jx-hatch)" />}
      <text x={n.x + n.w + 6} y={n.y + Math.min(h / 2, 12) + 3} className="jx-nl">{clip(n.label, 26)}</text>
      {h >= 22 && <text x={n.x + n.w + 6} y={n.y + Math.min(h / 2, 12) + 16} className="jx-ns">{fmtPct(pctOf(n.sessions, total))} · {num(n.sessions)}{n.exits ? ` · ${num(n.exits)} left` : ''}</text>}
    </g>
  )
}

/* ── Path list: the same journeys as an expandable tree (works on a phone) ── */

function PathList({ tree, depth, where, onSelect }: { tree: JourneyTree; depth: number; where: JourneyConstraint[]; onSelect: (c: JourneyConstraint[]) => void }) {
  const roots = useMemo(() => buildPathTree(tree.paths, depth), [tree, depth])
  const [open, setOpen] = useState<Set<string>>(new Set())
  const total = tree.meta.sessions
  const toggleOpen = (k: string) => setOpen(s => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n })
  const renderRow = (node: PathNode, parent: number, level: number): React.ReactElement => {
    const key = node.steps.join('\u0001')
    const isOpen = open.has(key)
    const cs = constraintsFromPath(node.steps)
    const selected = sameConstraints(cs, where)
    return (
      <li key={key}>
        <div className={`jx-row${selected ? ' sel' : ''}`} style={{ paddingLeft: level * 18 }}>
          {node.children.length > 0
            ? <button className="jx-exp" onClick={() => toggleOpen(key)} aria-expanded={isOpen} aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${node.label}`}>{isOpen ? '▾' : '▸'}</button>
            : <span className="jx-exp none" />}
          <button className="jx-pl" onClick={() => onSelect(cs)} title={node.steps.join(' → ')}>{clip(node.label, 38)}</button>
          <span className="jx-track"><span className="jx-fill" style={{ width: `${Math.max(2, Math.round((100 * node.sessions) / Math.max(1, total)))}%` }} /></span>
          <span className="jx-n">{num(node.sessions)}</span>
          <span className="jx-p">{fmtPct(pctOf(node.sessions, total))}{level > 0 ? ` · ${fmtPct(pctOf(node.sessions, parent))} of parent` : ''}</span>
          {node.ended > 0 && <span className="jx-x">{num(node.ended)} left here ({fmtPct(pctOf(node.ended, node.sessions))})</span>}
        </div>
        {isOpen && node.children.length > 0 && <ul>{node.children.map(c => renderRow(c, node.sessions, level + 1))}</ul>}
      </li>
    )
  }
  return <ul className="jx-tree" aria-label="Paths, expandable">{roots.map(r => renderRow(r, total, 0))}</ul>
}

/* ══════════ behavioural table ══════════ */

function Behavior({ table: t, tree, where, onSelect, filters, now }: { table: JourneyTable; tree: JourneyTree; where: JourneyConstraint[]; onSelect: (c: JourneyConstraint[]) => void; filters: JourneyFilters; now: number }) {
  const funnel = funnelRows(t.funnel)
  const next = nextSteps(tree, where)
  const cov = coverageFor(t.coverage.first_seen, filters.days, now)
  const covOf = (label: string) => cov.find(c => c.label === label)
  const act = Object.fromEntries(t.actions.map(a => [a.label, a]))
  const effectsChosen = t.effects.reduce((s, e) => s + e.chosen, 0)
  const g = t.gift
  const never = (label: string) => covOf(label)?.state === 'never'
  const partial = (label: string) => covOf(label)?.state === 'partial'
  const since = (label: string) => covOf(label)?.since?.slice(0, 10)

  const cell = (label: string, v: number, field: 'sessions' | 'occurrences' = 'sessions') =>
    never(label) ? <td className="num na" title="Never recorded: no data, not zero">not recorded</td>
      : <td className="num">{num(v)}{partial(label) ? <sup title={`Recording began ${since(label)}; earlier days in this range are unavailable, not zero`}> *</sup> : null}</td>

  return (
    <div className="jx-behavior">
      <div className="panelhead"><h2>Behaviour{where.length ? ' · selected journey' : ''}</h2><span className="readonly">{where.length ? constraintLabel(where) : 'All sessions in range'}</span></div>

      <div className="grid g2">
        <div className="panel">
          <div className="panelhead"><h2>Where they go next</h2><span className="readonly">Step to step</span></div>
          {next.basis === 'none' ? <div className="empty">No data for this point.</div> : (
            <>
              <div className="sublabel jx-from">{next.from} · {num(next.base)} sessions</div>
              <table>
                <thead><tr><th>Next step</th><th className="num">Sessions</th><th className="num">{next.basis === 'entry' ? 'Of all' : 'Conversion'}</th></tr></thead>
                <tbody>
                  {next.rows.length === 0 && next.basis !== 'entry' && <tr><td colSpan={3} className="na">{next.exited === null ? 'Beyond the deepest step recorded here.' : 'Nobody went further.'}</td></tr>}
                  {next.rows.map(r => <tr key={r.label}><td>{r.label}</td><td className="num">{num(r.sessions)}</td><td className="num">{fmtPct(r.pct)}</td></tr>)}
                  {next.exited && <tr className="jx-exitrow"><td>Left the site here</td><td className="num">{num(next.exited.sessions)}</td><td className="num">{fmtPct(next.exited.pct)} drop-off</td></tr>}
                </tbody>
              </table>
            </>
          )}
          <div className="sublabel">Conversion is the share of sessions at this point that went to each next step; drop-off is the share that left. Select a step or path in the flow to see it for that point.</div>
        </div>

        <div className="panel">
          <div className="panelhead"><h2>Milestones reached</h2><span className="readonly">Any order</span></div>
          {funnel.length === 0 ? <div className="empty">No sessions.</div> : (
            <table>
              <thead><tr><th>Milestone</th><th className="num">Sessions</th><th className="num">Of all</th></tr></thead>
              <tbody>{funnel.map((r, i) => (
                <tr key={r.stage}>
                  <td>{r.stage}</td>
                  {i === 0 || !never(r.stage) ? <td className="num">{num(r.reached)}</td> : <td className="num na">not recorded</td>}
                  <td className="num">{i === 0 || !never(r.stage) ? fmtPct(r.ofAll) : ''}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <div className="sublabel">Sessions that reached each milestone at any point. Order is not enforced (a visitor can start a generation without the Curator), so this is not a sequential funnel. Milestones with no recorded data are marked, never shown as 0.</div>
        </div>
      </div>

      <div className="grid g2">
        <div className="panel">
          <div className="panelhead"><h2>What people did</h2><span className="readonly">Sessions · times</span></div>
          <table>
            <thead><tr><th>Action</th><th className="num">Sessions</th><th className="num">Times</th></tr></thead>
            <tbody>
              {([
                ['Photo uploaded', 'Photo upload completed'], ['Curator', 'Curator used'], ['Generation started', 'Generation started'],
                ['Request succeeded', 'Request succeeded (HTTP 2xx)'], ['Request failed', 'Request failed'],
                ['Generation completed', 'Generation completed (an image was produced)'],
                ['Quality passed', '  Quality passed'], ['Quality failed', '  Quality failed'], ['Quality unavailable', '  Quality unavailable (no verdict)'],
                ['Generation not completed', 'Generation not completed (request OK, no image)'],
                ['Checkout opened', 'Checkout opened'], ['Print checkout opened', 'Print checkout opened'], ['Purchase', 'Purchase'],
              ] as const).map(([label, text]) => {
                // "Generation completed" is every session that got a quality step of any kind: passed, failed or unavailable.
                const a = label === 'Generation completed'
                  ? { sessions: t.funnel.find(f => f.stage === 'Generation completed')?.reached ?? 0, occurrences: ['Quality passed', 'Quality failed', 'Quality unavailable'].reduce((n, l) => n + (act[l]?.occurrences ?? 0), 0) }
                  : act[label]
                return <tr key={label}><td className={text.startsWith('  ') ? 'jx-sub' : undefined}>{text.trim()}</td>{cell(label, a?.sessions ?? 0)}{never(label) ? <td className="num na">not recorded</td> : <td className="num">{num(a?.occurrences ?? 0)}</td>}</tr>
              })}
              <tr><td>Effects chosen at generation start</td>{never('Generation started') ? <td className="num na" colSpan={2}>not recorded</td> : <><td className="num">{num(t.effects.reduce((s, e) => Math.max(s, e.sessions), 0))}+</td><td className="num">{num(effectsChosen)}</td></>}</tr>
            </tbody>
          </table>
          <div className="sublabel">The request, the generation and the quality are different things: a request can succeed (HTTP 200) and still produce no image, and an image can be produced with no quality verdict. Quality is the pipeline's own existing check. * Recording began inside this range.</div>
        </div>
        <div className="panel">
          <div className="panelhead"><h2>Effects chosen</h2><span className="readonly">At generation start</span></div>
          {never('Generation started') ? <div className="empty">Not recorded yet. Effect choices are captured when a generation starts.</div>
            : t.effects.length === 0 ? <div className="empty">No effects recorded in this selection.</div> : (
            <table>
              <thead><tr><th>Effect</th><th className="num">Chosen</th><th className="num">Sessions</th></tr></thead>
              <tbody>{t.effects.map(e => <tr key={e.effect}><td>{e.effect}</td><td className="num">{num(e.chosen)}</td><td className="num">{num(e.sessions)}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      </div>

      <div className="grid g2">
        <div className="panel">
          <div className="panelhead"><h2>Entry pages and sources</h2><span className="readonly">First touch</span></div>
          {t.entries.length === 0 ? <div className="empty">No entries.</div> : (
            <div className="jx-tw"><table>
              <thead><tr><th>Entry page</th><th>Source</th><th className="num">Visitors</th><th className="num">Sessions</th><th className="num">Left at once</th></tr></thead>
              <tbody>{t.entries.map(e => (
                <tr key={e.page + e.source} className="jx-click" onClick={() => onSelect(constraintsFromNode(1, e.page))}>
                  <td>{e.page}</td><td>{e.source}</td><td className="num">{num(e.visitors)}</td><td className="num">{num(e.sessions)}</td><td className="num">{fmtPct(pctOf(e.bounced, e.sessions))}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
        <div className="panel">
          <div className="panelhead"><h2>Most common journeys</h2><span className="readonly">Select to filter</span></div>
          {t.journeys.length === 0 ? <div className="empty">No journeys.</div> : (
            <div className="jx-tw"><table>
              <thead><tr><th>Journey</th><th className="num">Sessions</th><th className="num">Share</th></tr></thead>
              <tbody>{t.journeys.map(j => (
                <tr key={j.steps.join('>')} className={`jx-click${sameConstraints(constraintsFromPath(j.steps), where) ? ' sel' : ''}`} onClick={() => onSelect(constraintsFromPath(j.steps))}>
                  <td>{j.steps.join(' → ')}</td><td className="num">{num(j.sessions)}</td><td className="num">{fmtPct(pctOf(j.sessions, t.totals.sessions))}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      </div>

      <div className="grid g2">
        <div className="panel">
          <div className="panelhead"><h2>Mobile versus desktop</h2></div>
          <div className="jx-tw"><table>
            <thead><tr><th>Device</th><th className="num">Visitors</th><th className="num">Sessions</th><th className="num">Avg steps</th><th className="num">Left at once</th><th className="num">Started a generation</th><th className="num">Reached checkout</th></tr></thead>
            <tbody>{t.devices.map(d => (
              <tr key={d.device}><td>{seriesName(d.device)}</td><td className="num">{num(d.visitors)}</td><td className="num">{num(d.sessions)}</td><td className="num">{d.avg_steps ?? '—'}</td>
                <td className="num">{fmtPct(pctOf(d.bounced, d.sessions))}</td>
                {never('Generation started') ? <td className="num na">not recorded</td> : <td className="num">{fmtPct(pctOf(d.started, d.sessions))}</td>}
                {never('Checkout opened') && never('Print checkout opened') ? <td className="num na">not recorded</td> : <td className="num">{fmtPct(pctOf(d.checkout, d.sessions))}</td>}</tr>
            ))}</tbody>
          </table></div>
        </div>
        <div className="panel">
          <div className="panelhead"><h2>New versus returning</h2></div>
          <table>
            <thead><tr><th></th><th className="num">Visitors</th><th className="num">Sessions</th><th className="num">Started a generation</th><th className="num">Purchased</th></tr></thead>
            <tbody>{[false, true].map(r => {
              const row = t.returning.find(x => x.returning === r)
              return <tr key={String(r)}><td>{r ? 'Returning' : 'New'}</td><td className="num">{num(row?.visitors ?? 0)}</td><td className="num">{num(row?.sessions ?? 0)}</td>
                {never('Generation started') ? <td className="num na">not recorded</td> : <td className="num">{fmtPct(pctOf(row?.started ?? 0, row?.sessions ?? 0))}</td>}
                {never('Purchase') ? <td className="num na">not recorded</td> : <td className="num">{fmtPct(pctOf(row?.purchased ?? 0, row?.sessions ?? 0))}</td>}</tr>
            })}</tbody>
          </table>
          <div className="sublabel">Returning = seen on an earlier day before this range began. Only as accurate as the length of time tracking has run.</div>
        </div>
      </div>

      <div className="grid g2">
        <div className="panel">
          <div className="panelhead"><h2>Gift Shop</h2><span className="readonly">Journeys follow filters</span></div>
          <table>
            <thead><tr><th>From visitor journeys</th><th className="num">Sessions</th></tr></thead>
            <tbody>{t.gift_journey.map(r => (
              <tr key={r.stage}><td>{r.stage}</td>{never(r.stage) ? <td className="num na" title="Never recorded: no data, not zero">not recorded</td> : <td className="num">{num(r.reached)}{partial(r.stage) ? <sup title={`Recording began ${since(r.stage)}; earlier days in this range are unavailable, not zero`}> *</sup> : null}</td>}</tr>
            ))}</tbody>
          </table>
          <table className="jx-gap">
            <thead><tr><th>From the Gift Shop's own records</th><th className="num">Gifts</th><th className="num">Of starts</th></tr></thead>
            <tbody>
              {([['Journeys started', g.starts], ['Reached previews', g.reached_previews], ['Accepted a result', g.accepted], ['Ordered', g.ordered], ['Saved and waiting', g.saved_waiting], ['Came back 30+ min later (activity proxy)', g.returned_later], ['Abandoned (expired unordered)', g.abandoned]] as const).map(([l, v]) =>
                <tr key={l}><td>{l}</td><td className="num">{num(v)}</td><td className="num">{l === 'Journeys started' ? '' : fmtPct(pctOf(v, g.starts))}</td></tr>)}
            </tbody>
          </table>
          <table className="jx-gap">
            <thead><tr><th>Quality of ready results (the pipeline's own check)</th><th className="num">Generations</th><th className="num">Previews</th></tr></thead>
            <tbody>
              <tr><td>Passed</td><td className="num">{num(g.quality.gen_passed)}</td><td className="num">{num(g.quality.prev_passed)}</td></tr>
              <tr><td>Below the bar</td><td className="num">{num(g.quality.gen_below_bar)}</td><td className="num">{num(g.quality.prev_below_bar)}</td></tr>
              <tr><td>Not scored</td><td className="num">{num(g.quality.gen_unscored)}</td><td className="num">{num(g.quality.prev_unscored)}</td></tr>
            </tbody>
          </table>
          <div className="sublabel">Visitor journeys cover visitors who accepted analytics cookies, on the Gift Shop page, and follow the filters and selection above. The Gift Shop's own records cover every gift and are not filtered. A resume means an existing gift was restored in a browser session that had not started one. The "came back" row is a last-activity proxy for the whole-gift records.</div>
        </div>
        <div className="panel">
          <div className="panelhead"><h2>What has been recorded, and since when</h2></div>
          <table>
            <thead><tr><th>Data</th><th>Recorded event</th><th>Status in this range</th></tr></thead>
            <tbody>{coverageByEvent(cov).map(c => (
              <tr key={c.event}><td>{c.labels.join(' · ')}</td><td><code>{c.event}</code></td>
                <td>{c.state === 'never' ? 'Never recorded: shown as "not recorded", not 0'
                  : c.state === 'partial' ? `Recording began ${c.since!.slice(0, 10)}: earlier days in this range are unavailable`
                  : `Recorded throughout (since ${c.since!.slice(0, 10)})`}</td></tr>
            ))}</tbody>
          </table>
          <div className="sublabel">Nothing before these dates is estimated or filled in. Events from the app's own requests (uploads, Curator, generations, checkout) are only recorded where the analytics tracker runs: the creation pages, for visitors who accepted analytics cookies.</div>
        </div>
      </div>
      <div className="panel jx-defs">
        <div className="panelhead"><h2>Definitions</h2><span className="readonly">Used everywhere in the Admin</span></div>
        <dl>
          <dt>Visitor</dt><dd>One browser, counted once however many times it comes back. It is an anonymous cookie, not a person or an account.</dd>
          <dt>Session (a visit)</dt><dd>One continuous visit: it ends after 30 minutes idle, and a new browser tab starts a new session. The Marketing tab's "Visits" now counts sessions, the same as here.</dd>
          <dt>Page view</dt><dd>Every page load, repeats and reloads included. A visitor can have many page views in one session.</dd>
          <dt>Request succeeded</dt><dd>The server answered the generation request with a success status (HTTP 2xx).</dd>
          <dt>Generation completed</dt><dd>An image was actually produced. A request can succeed and still produce no image.</dd>
          <dt>Quality passed / failed / unavailable</dt><dd>The generation pipeline's own existing quality check, reported separately from the request. "Unavailable" means no verdict exists (the check was off, skipped or not recorded). A failed quality verdict does not stop a render shipping where the pipeline says so; no extra check is run to produce these.</dd>
          <dt>Counted from</dt><dd>Only visitors who accepted analytics cookies. Nothing is recorded before consent, and nothing before tracking began is estimated or filled in.</dd>
        </dl>
      </div>
    </div>
  )
}

/* ══════════ styles: the existing panel tokens only ══════════ */

const CSS = `
.jx{margin-bottom:40px}
.jx-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:6px 0 18px}
.jx-sel{display:flex;flex-direction:column;gap:5px;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-soft);font-weight:600}
.jx-sel select{font:500 14px var(--sans);letter-spacing:0;text-transform:none;color:var(--text);background:var(--surface);border:1px solid var(--line-strong);border-radius:6px;padding:9px 10px;min-height:40px}
.jx-bar{display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-bottom:12px}
.jx-seg{display:inline-flex;border:1px solid var(--hairline);border-radius:6px;overflow:hidden}
.jx-seg button,.jx-levels button,.jx-chip button{font:600 12px var(--sans);padding:8px 12px;background:var(--surface);color:var(--text);border:0;cursor:pointer;min-height:36px}
.jx-seg button.on{background:var(--accent);color:var(--accent-ink)}
.jx-levels{display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--ink-soft)}
.jx-levels button{border:1px solid var(--hairline);border-radius:6px}.jx-levels button:disabled{opacity:.4;cursor:default}
.jx-chip{display:inline-flex;align-items:center;gap:10px;background:var(--vellum-300);border-radius:20px;padding:4px 6px 4px 14px;font-size:12px;max-width:100%}
.jx-chip button{border-radius:20px;background:var(--accent);color:var(--accent-ink);padding:4px 12px;min-height:28px}
.jx-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
.jx-svg{display:block;width:100%;min-width:680px;height:auto}
.jx-colhead{font:600 10px var(--sans);letter-spacing:.16em;text-transform:uppercase;fill:var(--ink-soft)}
.jx-link{stroke:var(--c-gold);cursor:pointer;transition:stroke-opacity .15s}.jx-link:hover,.jx-link:focus{stroke-opacity:.95!important;outline:none}.jx-link.sel{stroke:var(--oxblood);stroke-opacity:.62!important}
.jx-node{cursor:pointer}.jx-node.static{cursor:default}.jx-node.dim{opacity:.35}.jx-node:focus{outline:none}.jx-node:focus .jx-bar-main,.jx-node:hover .jx-bar-main{fill:var(--oxblood)}
.jx-bar-main{fill:var(--c-ink)}.jx-beyond{fill:var(--c-gold)}
.jx-nl{font:600 11.5px var(--sans);fill:var(--ink)}.jx-ns{font:500 10.5px var(--sans);fill:var(--ink-soft)}
.jx-nl,.jx-ns{paint-order:stroke;stroke:var(--surface);stroke-width:3.2px;stroke-linejoin:round}
.jx td.num,.jx th.num{padding-left:18px}.jx td.num{white-space:nowrap}.jx th.num{white-space:normal;line-height:1.25;vertical-align:bottom}
.jx-legend{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:12px;font-size:11px;color:var(--ink-soft)}
.jx-legend .lg{display:inline-block;width:18px;height:8px;margin-right:6px;border-radius:2px;vertical-align:middle}
.lg.flow{background:var(--c-gold)}.lg.exit{background:repeating-linear-gradient(45deg,var(--accent) 0 3px,var(--surface-3) 3px 5px)}.lg.beyond{background:var(--c-gold);border:1px solid var(--c-ink)}
.jx-tree,.jx-tree ul{list-style:none;margin:0;padding:0}
.jx-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid var(--hairline)}
.jx-row.sel{background:var(--vellum-300)}
.jx-exp{width:24px;height:24px;border:0;background:transparent;cursor:pointer;color:var(--ink-soft);font-size:13px}.jx-exp.none{display:inline-block;cursor:default}
.jx-pl{border:0;background:transparent;cursor:pointer;font:600 13px var(--sans);color:var(--ink);text-align:left;padding:4px 2px;min-height:32px}
.jx-track{flex:1 1 90px;min-width:70px;height:8px;background:var(--data-track);border-radius:4px;overflow:hidden}.jx-fill{display:block;height:100%;background:var(--c-gold)}
.jx-n{font-variant-numeric:tabular-nums;font-weight:700;font-size:13px}.jx-p{font-size:11px;color:var(--ink-soft)}.jx-x{font-size:11px;color:var(--oxblood)}
.jx-behavior{margin-top:34px}.jx-tw{overflow-x:auto}
.jx-click{cursor:pointer}.jx-click:hover td,.jx-click.sel td{background:var(--vellum-300)}
td.na{color:var(--taupe);font-style:italic;font-weight:400;white-space:nowrap}
.jx-fine{margin:6px 0 18px}.jx-sub{padding-left:22px!important;color:var(--ink-soft)}.jx-gap{margin-top:18px}
.jx-defs dl{margin:0;display:grid;grid-template-columns:minmax(150px,220px) 1fr;gap:10px 22px;font-size:13px}.jx-defs dt{font-weight:600;color:var(--ink)}.jx-defs dd{margin:0;color:var(--ink-soft);line-height:1.5}
@media(max-width:700px){.jx-defs dl{grid-template-columns:1fr;gap:2px}.jx-defs dd{margin-bottom:10px}}.jx-from{margin:0 0 10px;font-weight:600}.jx-exitrow td{color:var(--oxblood);font-weight:600}
@media(max-width:900px){.jx-filters{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){.jx-filters{grid-template-columns:1fr}.jx-bar{gap:10px}.jx-levels{flex-wrap:wrap}}
`
