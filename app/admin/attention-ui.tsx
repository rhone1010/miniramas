'use client'

// app/admin/attention-ui.tsx
//
// "Needs attention": the most prominent thing in Admin. A short list of unresolved, customer-impacting incidents, worst first.
// Critical items are marked by a strong severity edge and chip, not by flooding the page red. Each item opens to show exactly
// what we know and how we know it, and where to look in an existing Admin view.
//
// "Launch AI Solver" is a DISABLED placeholder: it is a button that cannot be pressed, has no handler, and calls nothing.

import { useState } from 'react'
import type { Attention, Incident, Severity } from '@/lib/admin/attention'
import { SEVERITY_LABEL, formatAge } from '@/lib/admin/attention'
import { ACK_REASONS, type AckReason } from '@/lib/admin/panel-types'
import { tabLabel, type AdminTab } from '@/lib/admin/tabs'

export type GoTo = (link: { tab: AdminTab; focus?: string; query?: string }) => void

/** Each returns null on success or a plain-words error. Supplied only when acknowledging is available (migration 070). */
export type AckActions = {
  ack: (i: Incident, reason: AckReason, note: string) => Promise<string | null>
  restore: (key: string) => Promise<string | null>
}

function AckForm({ i, actions }: { i: Incident; actions: AckActions }) {
  const [reason, setReason] = useState<AckReason>('test')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const needNote = reason !== 'test'
  return (
    <form className="a-ackform" onSubmit={async e => {
      e.preventDefault()
      if (busy) return
      setBusy(true); setErr(null)
      const r = await actions.ack(i, reason, note.trim())
      setBusy(false)
      if (r) setErr(r)
    }}>
      <label className="a-hint" htmlFor={`ack-r-${i.key}`}>Mark as</label>
      <select id={`ack-r-${i.key}`} className="field" value={reason} onChange={e => setReason(e.target.value as AckReason)}>
        {(Object.keys(ACK_REASONS) as AckReason[]).map(k => <option key={k} value={k}>{ACK_REASONS[k]}</option>)}
      </select>
      <input className="field a-note" value={note} maxLength={500} onChange={e => setNote(e.target.value)}
        placeholder={needNote ? 'Note (required)' : 'Note (optional)'} aria-label="Note" />
      <button type="submit" className="btn ghost small" disabled={busy || (needNote && note.trim().length < 3)}>{busy ? 'Saving…' : 'Acknowledge'}</button>
      <span className={`a-msg${err ? ' err' : ''}`} role="status">{err ?? 'Moves it out of the count. It returns if its status changes.'}</span>
    </form>
  )
}

const SEV_PILL: Record<Severity, string> = { critical: 'p-bad', warning: 'p-warn', info: 'p-info' }

export function SeverityPill({ s }: { s: Severity }) {
  return <span className={`pill sev ${SEV_PILL[s]}`}>{SEVERITY_LABEL[s]}</span>
}

const PAYMENT_LABEL = { confirmed: 'Confirmed', unverified: 'Not verified', not_applicable: 'Not applicable' } as const

export function IncidentCard({ i, onGo, open, actions }: { i: Incident; onGo: GoTo; open?: boolean; actions?: AckActions }) {
  // A UUID is shortened for the summary line (the full value is in the details); a readable id such as INC-20261105-AB12 is kept whole.
  const short = (v: string) => (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v) ? v.slice(0, 8) : v)
  const sub = [i.customer, ...i.refs.slice(0, 1).map(r => `${r.label} ${short(r.value)}`)].filter(Boolean).join(' · ')
  return (
    <details className={`alert sev-${i.severity}`} id={i.key} open={open}>
      <summary>
        <SeverityPill s={i.severity} />
        <span className="a-title">{i.title}</span>
        <span className="a-age" suppressHydrationWarning>{formatAge(i.ageMinutes)}<small>{i.status}</small></span>
        <svg className="a-chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {sub && <span className="a-sub">{sub}{i.longStanding ? ' · long-standing' : ''}</span>}
      </summary>
      <div className="a-body">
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
        {actions && <AckForm i={i} actions={actions} />}
      </div>
    </details>
  )
}

function AckedRow({ x, actions }: { x: Attention['acknowledged'][number]; actions?: AckActions }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const { incident: i, ack } = x
  return (
    <div className="ackd-row" id={i.key}>
      <SeverityPill s={i.severity} />
      <div className="grow">
        <div className="t">{i.title}</div>
        <div className="m">{[i.customer, ...i.refs.slice(0, 1).map(r => `${r.label} ${r.value.slice(0, 8)}`)].filter(Boolean).join(' · ')}</div>
        <div className="m">{ACK_REASONS[ack.reason]} · {new Date(ack.created_at).toLocaleDateString('en-GB', { dateStyle: 'medium' })}{ack.note ? ` · ${ack.note}` : ''}</div>
      </div>
      {actions && <button type="button" className="btn ghost small" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null)
        const r = await actions.restore(i.key)
        setBusy(false); if (r) setErr(r)
      }}>{busy ? 'Restoring…' : 'Restore to Needs attention'}</button>}
      {err && <span className="a-msg err" role="status">{err}</span>}
    </div>
  )
}

export function NeedsAttention({ a, onGo, actions }: { a: Attention; onGo: GoTo; actions?: AckActions }) {
  const { counts, incidents, coverage, acknowledged } = a
  const current = incidents.filter(i => !i.longStanding)
  const older = incidents.filter(i => i.longStanding)
  const clear = incidents.length === 0
  return (
    <section className="card attn" aria-labelledby="attn-h" id="needs-attention">
      <div className="attn-head">
        <h2 id="attn-h">Needs attention</h2>
        <span className="readonly" style={{ marginLeft: 0 }}>Unresolved customer-impacting issues, whatever the date range</span>
        <div className="attn-counts" aria-label="Counts by severity">
          <span className={`pill ${counts.critical ? 'p-bad' : 'p-mute'}`}>{counts.critical} Critical</span>
          <span className={`pill ${counts.warning ? 'p-warn' : 'p-mute'}`}>{counts.warning} Warning</span>
          <span className={`pill ${counts.info ? 'p-info' : 'p-mute'}`}>{counts.info} Informational</span>
        </div>
      </div>
      <div className="attn-body">
        {clear && (
          <div className="attn-empty">
            <div className="empty good" style={{ padding: 0 }}>
              {coverage.unavailable.length === 0
                ? 'Nothing is asking for you. Every source below was checked and no customer is waiting on a failure.'
                : 'No problems found in the sources that could be checked. Some sources could not be checked (see below), so this is not a full all-clear.'}
            </div>
          </div>
        )}
        {current.map((i, n) => <IncidentCard key={i.key} i={i} onGo={onGo} actions={actions} open={i.severity === 'critical' && n < 3} />)}
        {older.length > 0 && <div className="attn-group">Long-standing, unresolved for 30 days or more ({older.length})</div>}
        {older.map(i => <IncidentCard key={i.key} i={i} onGo={onGo} actions={actions} />)}
      </div>
      {acknowledged.length > 0 && (
        <details className="ackd">
          <summary>Acknowledged ({acknowledged.length}): not counted, kept here so nothing disappears</summary>
          {acknowledged.map(x => <AckedRow key={x.incident.key} x={x} actions={actions} />)}
        </details>
      )}
      <div className="attn-cover">
        <b>Checked:</b> {coverage.checked.join(' · ')}
        {coverage.unavailable.length > 0 && <><br /><b>Not checked:</b> {coverage.unavailable.join(' · ')}</>}
        {coverage.note && <><br />{coverage.note}</>}
      </div>
    </section>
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
