'use client'

// app/admin/attention-ui.tsx
//
// "Needs attention": the incident queue. Severity (Critical / Warning / Informational) says how bad it is. WORKFLOW status says what a
// person has decided about it, and is separate:
//   Urgent                      stays in the active queue, first and marked
//   Known issue / Testing / Resolved   leave the active queue (listed under Acknowledged)
//   Archived                    history
// Changing the workflow status writes one note (migration 070/071) and never touches an order, payment or fulfilment record. An
// incident returns to the active queue by itself if its underlying status changes after it was marked.
//
// "Launch AI Solver" is a DISABLED placeholder: a button that cannot be pressed, has no handler, and calls nothing.

import { useState } from 'react'
import type { Attention, Incident, Severity } from '@/lib/admin/attention'
import { SEVERITY_LABEL, formatAge } from '@/lib/admin/attention'
import { ACK_BUCKET, ACK_REASONS, type AckReason, type AckRow } from '@/lib/admin/panel-types'
import type { AdminTab } from '@/lib/admin/tabs'

export type GoTo = (link: { tab: AdminTab; focus?: string; query?: string }) => void

/** Each returns null on success or a plain-words error. Supplied only when workflow changes are available (migration 070). */
export type AckActions = {
  ack: (i: Incident, reason: AckReason, note: string) => Promise<string | null>
  restore: (key: string) => Promise<string | null>
}

const SEV_PILL: Record<Severity, string> = { critical: 'p-bad', warning: 'p-warn', info: 'p-info' }
const WF_PILL: Record<AckReason, string> = { urgent: 'p-bad', known: 'p-warn', test: 'p-mute', resolved: 'p-ok', archived: 'p-mute' }
const REASON_ORDER: AckReason[] = ['urgent', 'known', 'test', 'resolved', 'archived']
const dateOf = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { dateStyle: 'medium' })

export function SeverityPill({ s }: { s: Severity }) {
  return <span className={`pill sev ${SEV_PILL[s]}`}>{SEVERITY_LABEL[s]}</span>
}
export function WorkflowPill({ r }: { r: AckReason }) {
  return <span className={`pill wf ${WF_PILL[r]}`}>{ACK_REASONS[r]}</span>
}

const PAYMENT_LABEL = { confirmed: 'Confirmed', unverified: 'Not verified', not_applicable: 'Not applicable' } as const

function WorkflowForm({ i, actions, current }: { i: Incident; actions: AckActions; current?: AckRow }) {
  const [reason, setReason] = useState<AckReason>(current?.reason ?? 'known')
  const [note, setNote] = useState(current?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const needNote = reason === 'known' || reason === 'resolved'
  const bucket = current ? ACK_BUCKET[current.reason] : 'active'
  const run = async (fn: () => Promise<string | null>) => { if (busy) return; setBusy(true); setMsg(null); const r = await fn(); setBusy(false); if (r) setMsg(r) }
  return (
    <form className="a-ackform" onSubmit={e => { e.preventDefault(); void run(() => actions.ack(i, reason, note.trim())) }}>
      <label className="a-hint" htmlFor={`wf-r-${i.key}`}>Workflow status</label>
      <select id={`wf-r-${i.key}`} className="field" value={reason} onChange={e => setReason(e.target.value as AckReason)}>
        {REASON_ORDER.map(k => <option key={k} value={k}>{ACK_REASONS[k]}</option>)}
      </select>
      <input className="field a-note" value={note} maxLength={500} onChange={e => setNote(e.target.value)}
        placeholder={needNote ? 'Note (required)' : 'Note (optional)'} aria-label="Note" />
      <button type="submit" className="btn small" disabled={busy || (needNote && note.trim().length < 3) || (current?.reason === reason && (current.note ?? '') === note.trim())}>{busy ? 'Saving…' : 'Save status'}</button>
      {current && <button type="button" className="btn ghost small" disabled={busy} onClick={() => void run(() => actions.restore(i.key))}>
        {bucket === 'active' ? 'Clear Urgent' : 'Restore to active queue'}</button>}
      <span className={`a-msg${msg ? ' err' : ''}`} role="status">
        {msg ?? (reason === 'urgent' ? 'Keeps it first in the active queue.' : reason === 'archived' ? 'Moves it to Archived history.' : 'Moves it out of the active queue. It returns if its status changes.')}
      </span>
    </form>
  )
}

function History({ rows }: { rows: AckRow[] }) {
  if (rows.length === 0) return null
  return (
    <div>
      <div className="a-hint" style={{ marginBottom: 4 }}>History</div>
      <ol className="a-hist">
        {rows.map(r => (
          <li key={r.id}>
            <WorkflowPill r={r.reason} /> <span>{dateOf(r.created_at)}</span>
            {r.note && <span className="a-hnote"> · {r.note}</span>}
            <span className="a-hint"> · {r.revoked_at ? `ended ${dateOf(r.revoked_at)}` : 'current'}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function IncidentCard({ i, onGo, open, actions, mark, reopened, history }: {
  i: Incident; onGo: GoTo; open?: boolean; actions?: AckActions
  mark?: AckRow; reopened?: { ack: AckRow; nowStatus: string }; history?: AckRow[]
}) {
  // A UUID is shortened for the summary line (the full value is in the details); a readable id such as INC-20261105-AB12 is kept whole.
  const short = (v: string) => (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v) ? v.slice(0, 8) : v)
  const sub = [i.customer, ...i.refs.slice(0, 1).map(r => `${r.label} ${short(r.value)}`)].filter(Boolean).join(' · ')
  return (
    <details className={`alert sev-${i.severity}${mark?.reason === 'urgent' ? ' is-urgent' : ''}`} id={i.key} open={open}>
      <summary>
        <SeverityPill s={i.severity} />
        {mark && <WorkflowPill r={mark.reason} />}
        <span className="a-title">{i.title}</span>
        <span className="a-age" suppressHydrationWarning>{formatAge(i.ageMinutes)}<small>{i.status}</small></span>
        <svg className="a-chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {sub && <span className="a-sub">{sub}{i.longStanding ? ' · long-standing' : ''}</span>}
      </summary>
      <div className="a-body">
        {reopened && (
          <div className="banner warn" role="status"><div><b>Reopened automatically.</b> It was marked <b>{ACK_REASONS[reopened.ack.reason]}</b> on {dateOf(reopened.ack.created_at)} when its status was
            &ldquo;{reopened.ack.status_at_ack}&rdquo;. Its status is now &ldquo;{reopened.nowStatus}&rdquo;, so it needs a fresh look.</div></div>
        )}
        {mark && (
          <p className="a-detail"><b>{ACK_REASONS[mark.reason]}</b> since {dateOf(mark.created_at)}{mark.note ? `: ${mark.note}` : '.'}</p>
        )}
        <p className="a-detail">{i.detail}</p>
        <dl className="a-facts">
          <div><dt>Customer</dt><dd>{i.customer ?? 'Not tied to one customer'}</dd></div>
          {i.refs.map(r => <div key={r.label}><dt>{r.label}</dt><dd className="mono">{r.value}</dd></div>)}
          <div><dt>Began</dt><dd suppressHydrationWarning>{new Date(i.since).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · unresolved for {formatAge(i.ageMinutes)}</dd></div>
          <div><dt>Status</dt><dd>{i.status}</dd></div>
          <div><dt>Payment</dt><dd>{PAYMENT_LABEL[i.payment.state]}<br /><span className="a-hint">{i.payment.note}</span></dd></div>
        </dl>
        <div>
          <div className="a-hint" style={{ marginBottom: 4 }}>What this is based on</div>
          <ul className="a-ev">{i.evidence.map((e, n) => <li key={n}>{e}</li>)}</ul>
        </div>
        <div className="a-acts">
          <button type="button" className="btn small" onClick={() => onGo({ tab: i.link.tab, focus: i.link.focus, query: i.link.query })}>{i.link.label}</button>
          <button type="button" className="btn ghost small" disabled aria-disabled="true" title="Not available yet">Launch AI Solver</button>
          <span className="a-hint">AI Solver is not available yet. It does nothing and changes no records.</span>
        </div>
        {actions && <WorkflowForm i={i} actions={actions} current={mark} />}
        {history && <History rows={history} />}
      </div>
    </details>
  )
}

export type AttentionView = 'active' | 'acknowledged' | 'archived'

/** The always-visible summary of the queue: active counts by severity, and the acknowledged and archived totals, kept apart. */
export function AttentionSummary({ a }: { a: Attention }) {
  const { counts } = a
  return (
    <>
      <span className={`pill ${counts.critical ? 'p-bad' : 'p-mute'}`}>{counts.critical} Critical</span>
      <span className={`pill ${counts.warning ? 'p-warn' : 'p-mute'}`}>{counts.warning} Warning</span>
      <span className={`pill ${counts.info ? 'p-info' : 'p-mute'}`}>{counts.info} Info</span>
      {a.ackAvailable && <span className="a-hint" style={{ marginLeft: 4 }}>Active {a.incidents.length} · Acknowledged {a.acknowledged.length} · Archived {a.archived.length}</span>}
    </>
  )
}

export function NeedsAttention({ a, onGo, actions }: { a: Attention; onGo: GoTo; actions?: AckActions }) {
  const { incidents, coverage, acknowledged, archived } = a
  const [view, setView] = useState<AttentionView>('active')
  const current = incidents.filter(i => !i.longStanding || a.urgent[i.key])
  const older = incidents.filter(i => i.longStanding && !a.urgent[i.key])
  const clear = incidents.length === 0
  const card = (i: Incident, n: number, extra: Partial<Parameters<typeof IncidentCard>[0]> = {}) => (
    <IncidentCard key={i.key} i={i} onGo={onGo} actions={actions} mark={a.urgent[i.key]} reopened={a.reopened[i.key]} history={a.history[i.key]}
      open={i.severity === 'critical' && n < 3} {...extra} />
  )
  const listOf = (rows: typeof acknowledged, empty: string) => rows.length === 0
    ? <div className="attn-empty"><div className="empty" style={{ padding: 0 }}>{empty}</div></div>
    : rows.map(x => <IncidentCard key={x.incident.key} i={x.incident} onGo={onGo} actions={actions} mark={x.ack} history={a.history[x.incident.key]} />)

  return (
    <div className="card attn" id="needs-attention-card">
      <div className="attn-head">
        <span className="readonly" style={{ marginLeft: 0 }}>Unresolved customer-impacting issues, whatever the date range</span>
        {a.ackAvailable && (
          <div className="attn-views" role="group" aria-label="Queue">
            {([['active', `Active (${incidents.length})`], ['acknowledged', `Acknowledged (${acknowledged.length})`], ['archived', `Archived (${archived.length})`]] as Array<[AttentionView, string]>).map(([id, l]) => (
              <button key={id} type="button" className="chip" aria-pressed={view === id} onClick={() => setView(id)}>{l}</button>
            ))}
          </div>
        )}
      </div>
      <div className="attn-body">
        {view === 'active' && (
          <>
            {clear && (
              <div className="attn-empty">
                <div className="empty good" style={{ padding: 0 }}>
                  {coverage.unavailable.length === 0
                    ? 'Nothing is asking for you. Every source below was checked and no customer is waiting on a failure.'
                    : 'No problems found in the sources that could be checked. Some sources could not be checked (see below), so this is not a full all-clear.'}
                  {acknowledged.length + archived.length > 0 && ` ${acknowledged.length + archived.length} acknowledged or archived ${acknowledged.length + archived.length === 1 ? 'item is' : 'items are'} listed separately.`}
                </div>
              </div>
            )}
            {current.map((i, n) => card(i, n))}
            {older.length > 0 && <div className="attn-group">Long-standing, unresolved for 30 days or more ({older.length})</div>}
            {older.map((i, n) => card(i, 99 + n))}
          </>
        )}
        {view === 'acknowledged' && listOf(acknowledged, 'Nothing is acknowledged. Mark an incident as Known issue, Testing / sample data, or Resolved to move it here.')}
        {view === 'archived' && listOf(archived, 'Nothing is archived.')}
      </div>
      <div className="attn-cover">
        <b>Checked:</b> {coverage.checked.join(' · ')}
        {coverage.unavailable.length > 0 && <><br /><b>Not checked:</b> {coverage.unavailable.join(' · ')}</>}
        {coverage.note && <><br />{coverage.note}</>}
        {!a.ackAvailable && <><br />Marking incidents as Urgent, Known, Testing, Resolved or Archived is not installed yet (migration 070).</>}
      </div>
    </div>
  )
}

/** The persistent header control: how many things need a person, from any tab. */
export function AlertChip({ a, onClick }: { a: Attention; onClick: () => void }) {
  const { critical, warning } = a.counts
  if (a.alertCount === 0) {
    return <button type="button" className="alertchip clear" onClick={onClick} aria-label={a.coverage.unavailable.length ? 'No problems found; some sources not checked' : 'Nothing needs attention'}>
      {a.coverage.unavailable.length ? 'No alerts · partial check' : 'No alerts'}</button>
  }
  return (
    <button type="button" className="alertchip" onClick={onClick} aria-label={`Needs attention: ${critical} critical, ${warning} warning`}>
      Needs attention
      {critical > 0 && <span className="n crit" title="Critical">{critical}</span>}
      {warning > 0 && <span className="n warn" title="Warning">{warning}</span>}
    </button>
  )
}
