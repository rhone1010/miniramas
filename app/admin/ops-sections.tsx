'use client'

// app/admin/ops-sections.tsx
//
// Admin Phase 2: Live activity (top of the Marketing tab) and AI operations (top of the Engine tab).
// Same classes and layout as the rest of the panel; no new navigation, no new analytics.
//
// Every number is labelled where it comes from:
//   Recorded   a count or timing the application wrote down.
//   Estimate   priced from fixed per-call rates (lib/admin/ai-rates.ts), NOT a provider invoice.
//
// Page views and visitors are kept apart on purpose: a page view is a page load, a visitor is one
// browser counted once. Paid commerce is shown in its own group, separate from beta/free activity.

import type { Activity, AiOps, SectionState } from '@/lib/admin/panel-types'
import { num, pct, secs, money } from '@/lib/admin/format'
import { estimateAttemptsCents } from '@/lib/admin/ai-rates'

const Tag = ({ kind }: { kind: 'recorded' | 'estimate' }) =>
  <span className={`tag ${kind}`}>{kind === 'recorded' ? 'Recorded' : 'Estimate'}</span>

function Stat({ label, value, sub, kind }: { label: string; value: string; sub?: string; kind?: 'recorded' | 'estimate' }) {
  return (
    <div className="card">
      <h3>{label} {kind && <Tag kind={kind} />}</h3>
      <div className="stat">{value}</div>
      {sub && <div className="sublabel">{sub}</div>}
    </div>
  )
}

function Unavailable({ state, what }: { state: SectionState | undefined; what: string }) {
  return (
    <div className="panel">
      <div className="panelhead"><h2>{what}</h2></div>
      <div className="empty">
        {state === 'not_installed'
          ? 'Not installed yet. This section turns on when migration 064 is applied; nothing else is affected.'
          : 'Could not be loaded right now. The rest of the panel is unaffected; check the server log.'}
      </div>
    </div>
  )
}

const ratio = (a: number, b: number) => (b > 0 ? Math.round((1000 * a) / b) / 10 : null)

/* ══════════ LIVE ACTIVITY ══════════ */

export function ActivitySection({ a, state }: { a: Activity | null | undefined; state?: SectionState }) {
  if (!a) return <Unavailable state={state} what="Live activity" />
  const h = a.headline
  const days = a.daily.slice(-14)
  return (
    <section>
      <div className="panelhead"><h2>Live activity</h2><span className="readonly">Last {a.days} {a.days === 1 ? 'day' : 'days'}</span></div>
      <div className="grid g4">
        <Stat kind="recorded" label="Visitors" value={num(h.visitors)} sub={`${num(h.returning_visitors)} returning · each browser counted once`} />
        <Stat kind="recorded" label="Sessions" value={num(h.sessions)} sub={h.sessions ? `${(h.page_views / h.sessions).toFixed(1)} page views per session` : undefined} />
        <Stat kind="recorded" label="Page views" value={num(h.page_views)} sub="every page load, repeats included" />
        <Stat kind="recorded" label="Registrations" value={num(h.registrants)} sub={`${num(h.signed_in_users)} signed-in users seen`} />
      </div>
      <div className="grid g4">
        <Stat kind="recorded" label="Active now" value={num(h.active_now)} sub="visitors in the last 30 minutes" />
        <Stat kind="recorded" label="Last 24 hours" value={num(h.last_24h)} sub="distinct visitors" />
        <Stat kind="recorded" label="Reached checkout" value={num(h.reached_checkout)} sub="paid commerce, kept apart from beta activity" />
        <Stat kind="recorded" label="Purchasers" value={num(h.purchasers)} sub={`${pct(ratio(h.purchasers, h.visitors))} of visitors`} />
      </div>

      <div className="grid g2">
        <div className="panel">
          <div className="panelhead"><h2>By day</h2><span className="readonly">Pacific time</span></div>
          {days.length === 0 ? <div className="empty">Nothing recorded in this period.</div> : (
            <table>
              <thead><tr><th>Day</th><th className="num">Visitors</th><th className="num">Sessions</th><th className="num">Page views</th><th className="num">Registrations</th></tr></thead>
              <tbody>{days.map(d => (
                <tr key={d.day}><td>{d.day}</td><td className="num">{num(d.visitors)}</td><td className="num">{num(d.sessions)}</td>
                  <td className="num">{num(d.page_views)}</td><td className="num">{num(d.registrants)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
        <div className="panel">
          <div className="panelhead"><h2>Pages</h2><span className="readonly">{num(a.pages_tracked)} tracked</span></div>
          {a.pages.length === 0 ? <div className="empty">No page views recorded in this period.</div> : (
            <table>
              <thead><tr><th>Page</th><th className="num">Page views</th><th className="num">Visitors</th></tr></thead>
              <tbody>{a.pages.map(p => (
                <tr key={p.path}><td>{p.path}</td><td className="num">{num(p.page_views)}</td><td className="num">{num(p.visitors)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>

      <div className="grid g2">
        <div className="panel">
          <div className="panelhead"><h2>Devices</h2></div>
          <table>
            <thead><tr><th>Device</th><th className="num">Visitors</th><th className="num">Sessions</th></tr></thead>
            <tbody>{a.devices.map(d => <tr key={d.device}><td>{d.device}</td><td className="num">{num(d.visitors)}</td><td className="num">{num(d.sessions)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="panel">
          <div className="panelhead"><h2>Countries</h2></div>
          <table>
            <thead><tr><th>Country</th><th className="num">Visitors</th></tr></thead>
            <tbody>{a.countries.map(c => <tr key={c.country}><td>{c.country}</td><td className="num">{num(c.visitors)}</td></tr>)}</tbody>
          </table>
        </div>
      </div>

      <div className="note"><span className="gold-rule" /><span>
        Coverage: tracking runs on the creation pages (Portraits, Pets, Groups, Wallpapers and the foyers) and, from 5 November 2026,
        on the homepage, gallery, community pages and the Gift Shop wizard. Earlier visits to those four were not recorded. Visitors
        who decline analytics are never counted. Gift Shop activity is also reported from its own records under Engine.
      </span></div>
    </section>
  )
}

/* ══════════ AI OPERATIONS ══════════ */

const SERIES_ORDER = ['portraits', 'pets', 'groups']
const seriesLabel = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function AiOpsSection({ o, state }: { o: AiOps | null | undefined; state?: SectionState }) {
  if (!o) return <Unavailable state={state} what="AI operations" />

  const requestedBy = new Map(o.crafts.map(c => [c.series, c]))
  const deliveredBy = new Map(o.delivered.map(d => [d.series, d.pieces]))
  const seriesRows = [...new Set([...SERIES_ORDER, ...requestedBy.keys(), ...deliveredBy.keys()])]
    .filter(s => requestedBy.has(s) || deliveredBy.has(s))
  const totalRequested = o.crafts.reduce((n, c) => n + c.requested, 0)

  const qa = o.portraits_qa
  const qaRequests = qa.reduce((n, r) => n + r.requests, 0)
  const qaPassed = qa.reduce((n, r) => n + r.passed, 0)
  const qaCost = qa.reduce((n, r) => n + r.est_cost_cents, 0)
  const qaAttempts = qa.reduce((n, r) => n + r.attempts, 0)

  const g = o.gift.generations, p = o.gift.previews
  const giftAttempts = g.attempts + p.attempts
  const giftEstCents = estimateAttemptsCents(giftAttempts)
  const failuresNow = qa.reduce((n, r) => n + r.failed + r.errored + r.stuck, 0) + g.failed + p.failed

  return (
    <section>
      <div className="panelhead"><h2>AI operations</h2><span className="readonly">Last {o.days} {o.days === 1 ? 'day' : 'days'}</span></div>
      <div className="grid g4">
        <Stat kind="recorded" label="Effects requested" value={num(totalRequested)} sub="all Series, at the credit gate" />
        <Stat kind="recorded" label="Portraits render pass rate" value={pct(ratio(qaPassed, qaRequests))} sub={`${num(qaPassed)} of ${num(qaRequests)} renders`} />
        <Stat kind="recorded" label="Failures and stuck jobs" value={num(failuresNow)} sub="failed, errored or stuck, across Portraits and Gift" />
        <Stat kind="estimate" label="Estimated generation cost" value={money(qaCost + giftEstCents)}
              sub={`Portraits ${money(qaCost)} · Gift at least ${money(giftEstCents)}`} />
      </div>

      <div className="panel">
        <div className="panelhead"><h2>By Series</h2><span className="readonly">Recorded</span></div>
        {seriesRows.length === 0 ? <div className="empty">Nothing recorded in this period.</div> : (
          <table>
            <thead><tr><th>Series</th><th className="num">Effects requested</th><th className="num">People</th><th className="num">Credits spent</th><th className="num">Pieces saved</th></tr></thead>
            <tbody>{seriesRows.map(s => {
              const r = requestedBy.get(s)
              return (
                <tr key={s}><td>{seriesLabel(s)}</td><td className="num">{num(r?.requested ?? 0)}</td><td className="num">{num(r?.people ?? 0)}</td>
                  <td className="num">{num(r?.credits_spent ?? 0)}</td><td className="num">{num(deliveredBy.get(s) ?? 0)}</td></tr>
              )
            })}</tbody>
          </table>
        )}
        <div className="sublabel">Requested counts effects started; saved counts pieces kept in collections. They are two records, not one pass rate. Only Portraits writes a render record.</div>
      </div>

      <div className="panel">
        <div className="panelhead"><h2>Portraits render pipeline</h2><span className="readonly">Recorded · cost is an estimate</span></div>
        {qa.length === 0 ? <div className="empty">No renders recorded in this period.</div> : (
          <table>
            <thead><tr>
              <th>Series</th><th className="num">Renders</th><th className="num">Passed</th><th className="num">Failed</th><th className="num">Errored</th>
              <th className="num">Turned away</th><th className="num">Stuck</th><th className="num">Median</th><th className="num">Slowest 5%</th>
              <th className="num">Attempts</th><th className="num">Est. cost</th>
            </tr></thead>
            <tbody>{qa.map(r => (
              <tr key={r.series}><td>{seriesLabel(r.series)}</td><td className="num">{num(r.requests)}</td><td className="num">{num(r.passed)}</td>
                <td className="num">{num(r.failed)}</td><td className="num">{num(r.errored)}</td><td className="num">{num(r.rejected + r.redirected)}</td>
                <td className="num">{num(r.stuck)}</td><td className="num">{secs(r.p50_ms)}</td><td className="num">{secs(r.p95_ms)}</td>
                <td className="num">{num(r.attempts)}</td><td className="num">{money(r.est_cost_cents)}</td></tr>
            ))}</tbody>
          </table>
        )}
        <div className="sublabel">{num(qaAttempts)} model attempts recorded. Cost is priced from the generator's fixed per-call rates, not a provider invoice.</div>
      </div>

      <div className="panel">
        <div className="panelhead"><h2>Gift Shop generation</h2><span className="readonly">Recorded · cost is an estimate</span></div>
        <table>
          <thead><tr><th></th><th className="num">Requests</th><th className="num">Ready</th><th className="num">Failed</th><th className="num">In flight</th>
            <th className="num">Attempts</th><th className="num">Median</th><th className="num">Slowest 5%</th></tr></thead>
          <tbody>
            <tr><td>Product generations</td><td className="num">{num(g.requests)}</td><td className="num">{num(g.ready)}</td><td className="num">{num(g.failed)}</td>
              <td className="num">{num(g.in_flight)}</td><td className="num">{num(g.attempts)}</td><td className="num">{secs(g.p50_ms)}</td><td className="num">{secs(g.p95_ms)}</td></tr>
            <tr><td>Preview packs</td><td className="num">{num(p.requests)}</td><td className="num">{num(p.ready)}</td><td className="num">{num(p.failed)}</td>
              <td className="num">{num(p.in_flight)}</td><td className="num">{num(p.attempts)}</td><td className="num">{secs(p.p50_ms)}</td><td className="num">{secs(p.p95_ms)}</td></tr>
          </tbody>
        </table>
        <div className="grid g4">
          <Stat kind="recorded" label="Free / beta generations" value={num(g.free_kind)} sub="free allowance" />
          <Stat kind="recorded" label="Paid generations" value={num(g.paid_kind)} sub="separate from free and beta" />
          <Stat kind="recorded" label="Corrections" value={num(g.correction_kind)} />
          <Stat kind="estimate" label="Estimated cost" value={`≥ ${money(giftEstCents)}`} sub={`${num(giftAttempts)} attempts at the NB2 rate; scoring calls are not recorded`} />
        </div>
        <div className="sublabel">Timing covers {num(g.timed)} generations and {num(p.timed)} previews that carry a recorded duration; older rows have none.</div>
      </div>

      <div className="panel">
        <div className="panelhead"><h2>Application errors by area</h2><span className="readonly">Recorded</span></div>
        {o.errors.length === 0 ? <div className="empty">No incidents in this period.</div> : (
          <table>
            <thead><tr><th>Area</th><th className="num">Incidents</th><th className="num">Occurrences</th></tr></thead>
            <tbody>{o.errors.map(e => <tr key={e.area}><td>{e.area}</td><td className="num">{num(e.incidents)}</td><td className="num">{num(e.occurrences)}</td></tr>)}</tbody>
          </table>
        )}
      </div>

      <div className="note"><span className="gold-rule" /><span>
        Not recorded anywhere yet: which model served each request (cost is by call type), the GPT-image refinement count, scoring-call counts,
        and any Pets or Groups render timing or failure record other than incidents. These need new recording in the generators and are not
        part of this change.
      </span></div>
    </section>
  )
}
