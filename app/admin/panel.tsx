'use client'

// app/admin/panel.tsx
//
// The control panel surface. A calm operational dashboard: Needs attention first, then the numbers, in a light or dark theme.
// Presentation only: the same data, the same endpoints, the same permissions. Styles live in admin-styles.ts (tokens, both themes).

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { PanelData } from '@/lib/admin/panel-types'
import { money, num, pct, secs, delta } from '@/lib/admin/format'
import { buildAttention, formatAge, incidentsForCustomer, funnelAvailability, SEVERITY_RANK, type Attention, type Incident } from '@/lib/admin/attention'
import { ADMIN_TABS, type AdminTab } from '@/lib/admin/tabs'
import PrintAssets from './print-assets'
import { ActivitySection, AiOpsSection } from './ops-sections'
import JourneyExplorer from './journey-explorer'
import { AlertChip, NeedsAttention, SeverityPill, type AckActions, type GoTo } from './attention-ui'
import ThemeSwitcher from './theme-switcher'
import { ADMIN_CSS } from './admin-styles'
import type { AdminEnvInfo } from '@/lib/admin/env'

type Focus = { tab: AdminTab; focus?: string; query?: string; nonce: number } | null

export default function Panel({
  data, days, env, adminEnv, initialTab,
}: { data: PanelData; days: number; env: string; adminEnv?: AdminEnvInfo; initialTab?: AdminTab }) {
  const [tab, setTab] = useState<AdminTab>(initialTab ?? 'overview')
  const [focus, setFocus] = useState<Focus>(null)
  const router = useRouter()
  const openIncidents = data.health?.open_incidents ?? 0

  // "Now" for ages comes from the evidence's own timestamp when there is one, so the server and the browser print the same text.
  const attention = useMemo(() => buildAttention({
    evidence: data.attention ?? null, fulfilment: data.fulfilment, health: data.health, overview: data.overview,
    now: new Date(data.attention?.generated_at ?? Date.now()),
    acks: data.acks ?? null,
  }), [data])

  // Acknowledging writes one note (migration 070), never an order or payment record. Offered only when the table exists.
  const ackError: Record<string, string> = {
    writes_disabled: 'Changes are only allowed from the Production Admin.', audit_unavailable: 'The change could not be audited, so it was not made.',
    not_installed: 'Acknowledgements are not installed yet (migration 070).', note_required: 'A note is required for this reason.',
    unauthorized: 'Your session has ended. Sign in again.',
  }
  const postAck = async (body: Record<string, unknown>): Promise<string | null> => {
    try {
      const res = await fetch('/api/admin/acks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (res.ok) { router.refresh(); return null }
      const j = await res.json().catch(() => ({})) as { error?: string }
      return ackError[j.error ?? ''] ?? 'Could not save. Nothing was changed.'
    } catch { return 'Could not reach the server. Nothing was changed.' }
  }
  const ackActions: AckActions | undefined = attention.ackAvailable ? {
    ack: (i, reason, note) => postAck({ action: 'ack', key: i.key, reason, note, status: i.status }),
    restore: key => postAck({ action: 'revoke', key }),
  } : undefined

  const go: GoTo = l => { setTab(l.tab); setFocus({ ...l, nonce: Date.now() }) }

  // After a link lands on a tab, bring the target row into view.
  useEffect(() => {
    if (!focus?.focus) return
    const el = document.getElementById(focus.focus)
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [focus, tab])

  const tabCount = (id: AdminTab) => (id === 'overview' ? attention.alertCount : 0)

  return (
    <>
      <style>{ADMIN_CSS}</style>

      {adminEnv && <EnvBanner info={adminEnv} />}

      <header className="mh">
        <div className="mh-mark" aria-hidden="true">C</div>
        <div>
          <h1>Control Panel</h1>
          <div className="eyebrow">Liten &amp; Co</div>
        </div>
        <div className="mh-right">
          <AlertChip a={attention} onClick={() => go({ tab: 'overview', focus: 'needs-attention' })} />
          <span className="envpill">Prodigi {env}</span>
          <ThemeSwitcher />
          <button className="signout" onClick={async () => {
            await fetch('/api/admin/auth/logout', { method: 'POST' })
            router.push('/admin/login')
          }}>Sign out</button>
          <button className="signout" title="Revoke every Admin session, on every device" onClick={async () => {
            if (!confirm('Sign out of every Admin session on every device?')) return
            const res = await fetch('/api/admin/auth/logout-all', { method: 'POST' })
            if (res.status === 409) { alert('Sessions can only be revoked once secure sessions are enabled.'); return }
            if (!res.ok) { alert('Could not sign out everywhere. Nothing was changed.'); return }
            router.push('/admin/login')
          }}>Sign out everywhere</button>
        </div>
      </header>

      <nav className="tabs" role="tablist">
        {ADMIN_TABS.map(([id, label]) => (
          <button key={id} role="tab" className="tab" aria-selected={tab === id} onClick={() => { setTab(id); setFocus(null) }}>
            {label}
            {tabCount(id) > 0 && <span className={`count${attention.counts.critical ? ' crit' : ''}`} aria-label={`${tabCount(id)} need attention`}>{tabCount(id)}</span>}
            {id === 'health' && openIncidents > 0 && <span className="dot" aria-label={`${openIncidents} open incidents`} />}
          </button>
        ))}
      </nav>

      <div className="wrap">
        {tab === 'overview'   && <Overview   d={data} days={days} router={router} attention={attention} go={go} actions={ackActions} />}
        {tab === 'engine'    && <><AiOpsSection o={data.aiOps} state={data.sections?.aiOps} /><Engine d={data} /></>}
        {tab === 'marketing'  && <><ActivitySection a={data.activity} state={data.sections?.activity} /><JourneyExplorer /><Marketing d={data} /></>}
        {tab === 'customers'  && <Customers  d={data} attention={attention} focus={focus} />}
        {tab === 'fulfilment' && <Fulfilment d={data} attention={attention} focus={focus} />}
        {tab === 'health'     && <Health     d={data} attention={attention} go={go} focus={focus} />}
        {tab === 'controls'   && <Controls   d={data} adminEnv={adminEnv} env={env} />}
      </div>
    </>
  )
}

/* ══════════ shared pieces ══════════ */

function PageHead({ title, sub }: { title: string; sub?: string }) {
  return <div className="pagehead"><h2>{title}</h2>{sub && <span className="sub">{sub}</span>}</div>
}

function Card({ label, value, sub, delta: dl }: {
  label: string; value: string; sub?: string
  delta?: { text: string; dir: 'up' | 'down' | 'flat' }
}) {
  return (
    <div className="card">
      <h3>{label}</h3>
      <div className="stat">{value}</div>
      {dl   && <div className={`delta ${dl.dir}`}>{dl.text}</div>}
      {sub  && <div className="sublabel">{sub}</div>}
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <div className="note"><span className="gold-rule" /><span>{children}</span></div>
}

function Empty({ what, good }: { what: string; good?: boolean }) {
  return <div className={`empty${good ? ' good' : ''}`}>Nothing recorded yet. {what}</div>
}

function Bar({ label, value, max, gold }: { label: string; value: number; max: number; gold?: boolean }) {
  const w = max > 0 ? Math.max(1, Math.round((value / max) * 100)) : 0
  return (
    <div className="bar">
      <span className="n" title={label}>{label}</span>
      <div className="track"><div className={`fill${gold ? ' gold' : ''}`} style={{ width: `${w}%` }} /></div>
      <span className="v">{num(value)}</span>
    </div>
  )
}

/** One stacked bar plus a legend that states every count, so colour is never the only signal. */
function Outcomes({ parts }: { parts: Array<{ label: string; value: number; cls: string }> }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  if (total === 0) return <div className="empty" style={{ padding: '8px 0' }}>No outcomes recorded in this range.</div>
  return (
    <div>
      <div className="stackbar" role="img" aria-label={parts.map(p => `${p.label} ${p.value}`).join(', ')}>
        {parts.filter(p => p.value > 0).map(p => <span key={p.label} className={p.cls} style={{ flexGrow: p.value }} title={`${p.label}: ${p.value}`} />)}
      </div>
      <div className="legend">
        {parts.map(p => <span key={p.label}><i className={`sw ${p.cls}`} />{p.label}<b>{num(p.value)}</b>{total >= 20 && p.value > 0 ? ` (${Math.round((100 * p.value) / total)}%)` : ''}</span>)}
      </div>
    </div>
  )
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/* ══════════ OVERVIEW ══════════ */

// A funnel step is a recorded event. "Not tracked" (never recorded) is shown differently from a real zero.
const FUNNEL: Array<{ key: 'visited' | 'series' | 'uploaded' | 'chose' | 'checkout' | 'paid'; label: string; event: string }> = [
  { key: 'visited',  label: 'Sessions started',  event: 'session_start' },
  { key: 'series',   label: 'Opened a Series',   event: 'series_view' },
  { key: 'uploaded', label: 'Uploaded a photo',  event: 'upload_complete' },
  { key: 'chose',    label: 'Chose a finish',    event: 'effect_add' },
  { key: 'checkout', label: 'Reached checkout',  event: 'checkout_open' },
  { key: 'paid',     label: 'Paid',              event: 'purchase_complete' },
]
const MIN_FOR_PERCENT = 30

function Overview({ d, days, router, attention, go, actions }: { d: PanelData; days: number; router: ReturnType<typeof useRouter>; attention: Attention; go: GoTo; actions?: AckActions }) {
  const o = d.overview
  const ai = d.aiOps
  const act = d.activity
  const label = days === 1 ? 'today' : days === 365 ? 'all time' : `last ${days} days`

  return (
    <section>
      <div className="pagehead" style={{ justifyContent: 'space-between' }}>
        <div className="pagehead"><h2>Overview</h2><span className="sub">Business and activity, {label}</span></div>
        <div className="range" role="group" aria-label="Date range">
          <span className="lbl">Range</span>
          {[[1, 'Today'], [7, '7 days'], [30, '30 days'], [365, 'All']].map(([v, l]) => (
            <button key={String(v)} className={`rbtn${days === v ? ' on' : ''}`} aria-pressed={days === v}
              onClick={() => router.push(`/admin?days=${v}`)}>{l}</button>
          ))}
        </div>
      </div>

      <NeedsAttention a={attention} onGo={go} actions={actions} />

      {!o ? <div className="card"><Empty what="The reporting functions may not be installed." /></div> : (
        <>
          <div className="grid g3">
            <Card label="Revenue" value={money(o.revenue_cents)} delta={delta(o.revenue_cents, o.revenue_prior_cents)}
                  sub={`Paid credit purchases and paid print orders, ${label}. Free beta use is not revenue.`} />
            <Card label="Paid print orders" value={num(o.prints)} delta={delta(o.prints, o.prints_prior, 'n')} sub={`Orders with a recorded payment, ${label}`} />
            <Card label="New customers" value={num(o.customers)} delta={delta(o.customers, o.customers_prior, 'n')} sub={`First seen ${label}`} />
          </div>

          <AiCreation d={d} label={label} />

          <div className="grid g23">
            <div className="panel">
              <div className="panelhead"><h2>Visitors and conversion</h2><span className="readonly">{label} · visitors who accepted analytics</span></div>
              <FunnelBlock o={o} tracked={d.attention?.tracked ?? null} />
            </div>
            <div className="panel">
              <div className="panelhead"><h2>Visitor activity</h2><span className="readonly">{label}</span></div>
              {!act ? <div className="empty">Live activity is not available yet.</div> : (
                <>
                  <div className="g3 grid" style={{ gap: 10 }}>
                    <div><div className="sublabel" style={{ marginTop: 0 }}>Visitors</div><div className="stat sm">{num(act.headline.visitors)}</div></div>
                    <div><div className="sublabel" style={{ marginTop: 0 }}>Sessions</div><div className="stat sm">{num(act.headline.sessions)}</div></div>
                    <div><div className="sublabel" style={{ marginTop: 0 }}>Page views</div><div className="stat sm">{num(act.headline.page_views)}</div></div>
                  </div>
                  <DailyBars rows={act.daily.map(x => ({ day: x.day, n: x.sessions }))} />
                  <div className="sublabel">Sessions per day. Full detail in Marketing.</div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  )
}

function DailyBars({ rows }: { rows: Array<{ day: string; n: number }> }) {
  if (!rows.length) return null
  const max = Math.max(...rows.map(r => r.n), 1)
  return (
    <div className="minibars" role="img" aria-label={`Sessions per day: ${rows.map(r => `${r.day} ${r.n}`).join(', ')}`}>
      {rows.map(r => <div className="mb" key={r.day} title={`${r.day}: ${r.n}`}><i style={{ height: `${Math.max(4, (r.n / max) * 100)}%` }} /><span>{r.day.slice(5)}</span></div>)}
    </div>
  )
}

function FunnelBlock({ o, tracked }: { o: NonNullable<PanelData['overview']>; tracked: Record<string, string> | null }) {
  const f = o.funnel
  const avail = funnelAvailability(tracked)
  const top = f.visited
  if (top === 0 && avail('session_start') !== 'tracked') return <Empty what="Sessions appear once visitors accept analytics on the live site." />
  const showPct = top >= MIN_FOR_PERCENT
  return (
    <>
      <div>
        {FUNNEL.map(s => {
          const val = f[s.key]
          const a = avail(s.event)
          const notTracked = a === 'not_tracked'
          return (
            <div className={`fstep${notTracked ? ' na' : ''}`} key={s.key}>
              <span className="n">{s.label}</span>
              <div className="track"><div className="fill" style={{ width: notTracked || !top ? '0%' : `${Math.max(val ? 1 : 0, (val / top) * 100)}%` }} /></div>
              <span className="v">
                {notTracked ? 'Not tracked yet' : <><b>{num(val)}</b>{s.key !== 'visited' && showPct && top ? ` · ${Math.round((val / top) * 1000) / 10}%` : ''}</>}
              </span>
            </div>
          )
        })}
      </div>
      <Note>
        Only visitors who accepted analytics are counted, so these are floors, not totals. A step marked &ldquo;Not tracked yet&rdquo; has never been
        recorded, which is different from zero.{!showPct && ` Percentages appear once there are at least ${MIN_FOR_PERCENT} sessions.`}
      </Note>
    </>
  )
}

function AiCreation({ d, label }: { d: PanelData; label: string }) {
  const ai = d.aiOps
  const o = d.overview!
  if (!ai) {
    return (
      <div className="grid g3">
        <Card label="Portrait render requests" value={num(o.crafts)} delta={delta(o.crafts, o.crafts_prior)}
              sub={`From the Portraits render log, ${label}. Pets and Groups are not in this count, and a request is not a finished piece.`} />
      </div>
    )
  }
  const requested = ai.crafts.reduce((s, c) => s + c.requested, 0)
  const saved = ai.delivered.reduce((s, c) => s + c.pieces, 0)
  const q = ai.portraits_qa.reduce((s, r) => ({ passed: s.passed + r.passed, failed: s.failed + r.failed, errored: s.errored + r.errored, rejected: s.rejected + r.rejected, redirected: s.redirected + r.redirected }), { passed: 0, failed: 0, errored: 0, rejected: 0, redirected: 0 })
  const gg = ai.gift.generations
  return (
    <div className="grid g23">
      <div className="panel">
        <div className="panelhead"><h2>AI creation</h2><span className="readonly">{label}</span></div>
        <div className="grid g3" style={{ gap: 12 }}>
          <div><div className="sublabel" style={{ marginTop: 0 }}>AI creation requests</div><div className="stat sm">{num(requested)}</div><div className="sublabel">Effects requested, every Series</div></div>
          <div><div className="sublabel" style={{ marginTop: 0 }}>Pieces saved</div><div className="stat sm">{num(saved)}</div><div className="sublabel">Finished artwork kept in collections</div></div>
          <div><div className="sublabel" style={{ marginTop: 0 }}>Gift Shop generations</div><div className="stat sm">{num(gg.ready)}<span style={{ fontSize: 14, fontWeight: 500 }}> / {num(gg.requests)}</span></div><div className="sublabel">ready of requested{gg.failed ? ` · ${num(gg.failed)} failed` : ''}</div></div>
        </div>
        <Note>A request is not a finished piece: requests include retries, rejected photos and renders that failed. &ldquo;Pieces saved&rdquo; is the count of finished artwork.</Note>
      </div>
      <div className="panel">
        <div className="panelhead"><h2>Portraits render outcomes</h2><span className="readonly">{label}</span></div>
        <Outcomes parts={[
          { label: 'Passed', value: q.passed, cls: 'seg-ok' }, { label: 'Failed', value: q.failed + q.errored, cls: 'seg-bad' },
          { label: 'Photo turned away', value: q.rejected, cls: 'seg-warn' }, { label: 'Sent to another Series', value: q.redirected, cls: 'seg-mute' },
        ]} />
        <div className="sublabel">Only Portraits keeps a pass/fail log. Pets and Groups are measured by pieces saved. More in Engine.</div>
      </div>
    </div>
  )
}

/* ══════════ ENGINE ══════════ */

export { Engine as EngineTab }

function Engine({ d }: { d: PanelData }) {
  const e = d.engine
  if (!e) return <Empty what="" />
  const out = e.outcomes
  const finishMax = Math.max(...e.by_finish.map(f => f.crafted), 1)

  return (
    <section>
      <PageHead title="Portraits render log" sub="Per-render detail for the Portraits Series: the only Series that records pass/fail and cost per render" />
      <div className="grid g4">
        <Card label="Renders" value={num(e.renders_all_time)} sub="all time" />
        <Card label="First-pass rate" value={pct(e.first_pass_pct)} sub="accepted without a retry" />
        <Card label="Cost per render" value={e.cost_per_render != null ? `$${e.cost_per_render}` : '—'}
              sub={`$${e.cost_per_passed ?? '—'} per passed render`} />
        <Card label="Kept pieces" value={num(e.kept_pieces)}
              sub={`${num(e.renders_all_time)} renders · ${num(e.attributed)} attributed`} />
      </div>

      <div className="grid g2">
        <div className="panel">
          <div className="panelhead"><h2>Finishes crafted</h2><span className="readonly">Last {e.days} days</span></div>
          {e.by_finish.length === 0 ? <Empty what="" /> : (
            <div>{e.by_finish.slice(0, 8).map(f => <Bar key={f.finish} label={f.finish} value={f.crafted} max={finishMax} />)}</div>
          )}
        </div>

        <div className="panel">
          <div className="panelhead"><h2>Where renders end</h2><span className="readonly">All renders recorded</span></div>
          <Outcomes parts={[
            { label: 'Passed', value: out.passed, cls: 'seg-ok' }, { label: 'Failed', value: out.failed, cls: 'seg-bad' },
            { label: 'Photo turned away', value: out.rejected, cls: 'seg-warn' }, { label: 'Sent to another Series', value: out.redirected, cls: 'seg-mute' },
          ]} />
          {out.redirected > 0 && (
            <Note>
              {out.redirected} {out.redirected === 1 ? 'photograph belonged' : 'photographs belonged'} in
              another room. Worth knowing which one.
            </Note>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panelhead"><h2>Cost and quality by finish</h2><span className="readonly">Last {e.days} days</span></div>
        {e.by_finish.length === 0 ? <Empty what="" /> : (
          <div className="tablewrap"><table>
            <thead><tr>
              <th>Finish</th><th className="num">Crafted</th><th className="num">First pass</th>
              <th className="num">Avg attempts</th><th className="num">Likeness</th><th className="num">Cost each</th>
            </tr></thead>
            <tbody>
              {e.by_finish.map(f => (
                <tr key={f.finish}>
                  <td>{f.finish}</td>
                  <td className="num">{num(f.crafted)}</td>
                  <td className="num">{pct(f.first_pct)}</td>
                  <td className="num">{f.avg_attempts ?? '—'}</td>
                  <td className="num">{f.likeness ?? '—'}</td>
                  <td className="num">{f.cost_each != null ? `$${f.cost_each}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
        <Note>
          First pass: accepted on the first attempt. Likeness: the quality score out of 10. Costs are the generator&apos;s per-call estimates, not invoices.
          This panel&apos;s counts cover Portraits only.
        </Note>
      </div>
    </section>
  )
}

/* ══════════ MARKETING ══════════ */

function Marketing({ d }: { d: PanelData }) {
  const m = d.marketing
  if (!m) return <Empty what="" />
  const h = m.headline
  const noData = h.visits === 0

  return (
    <section>
      <PageHead title="Traffic and sources" sub="Where visitors came from and what they opened" />
      <div className="grid g4">
        <Card label="Visits" value={num(h.visits)} sub={`sessions · ${num(h.people)} distinct visitors`} />
        <Card label="Series opened" value={num(h.series_views)} />
        <Card label="Print Shop opened" value={num(h.printshop)}
              sub={`${num(h.print_checkout)} reached checkout`} />
        <Card label="Print intent" value={h.printshop ? `${Math.round(100 * h.print_checkout / h.printshop)}%` : '—'}
              sub="opened → checkout" />
      </div>

      {noData ? (
        <div className="panel"><Empty what="Visits appear once visitors accept analytics on the live site." /></div>
      ) : (
        <>
          <div className="grid g2">
            <div className="panel">
              <div className="panelhead"><h2>Where they came from</h2></div>
              <div className="tablewrap"><table>
                <thead><tr><th>Source</th><th className="num">Visits</th><th className="num">Paid</th><th className="num">Rate</th></tr></thead>
                <tbody>
                  {m.sources.map(s => (
                    <tr key={s.source}>
                      <td>{s.source}</td>
                      <td className="num">{num(s.visits)}</td>
                      <td className="num">{num(s.paid)}</td>
                      <td className="num">{s.visits >= 20 ? `${Math.round(1000 * s.paid / s.visits) / 10}%` : <span title="Too few visits for a rate">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <div className="sublabel">A rate is shown only from 20 visits, so a single visit never reads as 100%.</div>
            </div>

            <div className="panel">
              <div className="panelhead"><h2>By campaign</h2></div>
              {m.campaigns.length === 0 ? (
                <div className="empty">No tagged traffic yet. Ad URLs need utm_campaign and utm_content.</div>
              ) : (
                <div className="tablewrap"><table>
                  <thead><tr><th>Campaign</th><th>Creative</th><th className="num">Visits</th><th className="num">Paid</th></tr></thead>
                  <tbody>
                    {m.campaigns.map((c, i) => (
                      <tr key={i}>
                        <td>{c.campaign}</td><td>{c.content}</td>
                        <td className="num">{num(c.visits)}</td><td className="num">{num(c.paid)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              )}
            </div>
          </div>

          <div className="grid g2">
            <div className="panel">
              <div className="panelhead"><h2>Rooms entered</h2></div>
              {m.rooms.length === 0 ? <Empty what="" /> : (
                <div>{m.rooms.map(r => <Bar key={r.room} label={r.room} value={r.n} max={Math.max(...m.rooms.map(x => x.n), 1)} />)}</div>
              )}
            </div>
            <div className="panel">
              <div className="panelhead"><h2>Pages opened</h2></div>
              {m.pages.length === 0 ? <Empty what="" /> : (
                <div>{m.pages.map(p => <Bar key={p.target} label={p.target} value={p.n} max={Math.max(...m.pages.map(x => x.n), 1)} gold />)}</div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  )
}

/* ══════════ CUSTOMERS ══════════ */

type CustFilter = 'all' | 'crafted_only' | 'repeat' | 'issues'

function Customers({ d, attention, focus }: { d: PanelData; attention: Attention; focus: Focus }) {
  const c = d.customers
  const [q, setQ] = useState(focus?.tab === 'customers' ? focus.query ?? '' : '')
  const [filter, setFilter] = useState<CustFilter>('all')
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => { if (focus?.tab === 'customers' && focus.query != null) setQ(focus.query) }, [focus])

  const people = c?.people ?? []
  const issuesBy = useMemo(() => {
    const m = new Map<string, Incident[]>()
    for (const p of people) { const list = incidentsForCustomer(attention.incidents, p.email); if (list.length) m.set(p.owner_key, list) }
    return m
  }, [people, attention.incidents])

  if (!c) return <Empty what="" />
  const needle = q.trim().toLowerCase()
  const rows = people.filter(p => {
    if (needle && !((p.email ?? '').toLowerCase().includes(needle) || p.owner_key.toLowerCase().includes(needle))) return false
    if (filter === 'crafted_only') return p.pieces > 0 && p.purchases === 0
    if (filter === 'repeat') return p.purchases > 1
    if (filter === 'issues') return issuesBy.has(p.owner_key)
    return true
  })
  // Incidents for a searched customer who is not among the 200 listed people still deserve to be seen.
  const orphan = needle ? attention.incidents.filter(i => i.customer && i.customer.toLowerCase().includes(needle) && !people.some(p => p.email && i.customer!.toLowerCase() === p.email.toLowerCase())) : []

  return (
    <section>
      <PageHead title="Customers" sub="Who they are, what they bought and made, and anything that needs attention" />
      <div className="grid g4">
        <Card label="Known customers" value={num(c.total)} />
        <Card label="Crafted, never bought" value={num(c.crafted_only)} sub="made something, no paid purchase" />
        <Card label="Bought more than once" value={num(c.repeat)} />
        <Card label="Credits held" value={num(c.credits_held)} sub="bought, not yet used. A balance, not a problem." />
      </div>

      <div className="panel">
        <div className="panelhead"><h2>Everyone</h2><span className="readonly">{num(rows.length)} of {num(people.length)} shown · most recent 200</span></div>
        <div className="toolbar" style={{ marginBottom: 14 }}>
          <input className="field" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search by email or account" aria-label="Search customers" />
          {([['all', 'Everyone'], ['crafted_only', 'Crafted, never bought'], ['repeat', 'Repeat buyers'], ['issues', 'With an open issue']] as Array<[CustFilter, string]>).map(([id, l]) => (
            <button key={id} type="button" className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>{l}{id === 'issues' ? ` (${issuesBy.size})` : ''}</button>
          ))}
        </div>

        {orphan.length > 0 && (
          <div className="banner warn" style={{ marginBottom: 14 }}>
            <div><b>{orphan.length} open {orphan.length === 1 ? 'issue' : 'issues'} for this search</b> belong to a customer outside the latest 200 listed.
              {orphan.map(i => <div key={i.key}>{i.title} · {i.customer} · <span suppressHydrationWarning>{formatAge(i.ageMinutes)}</span></div>)}</div>
          </div>
        )}

        {rows.length === 0 ? <div className="empty">{people.length === 0 ? 'No customers yet.' : 'No customers match.'}</div> : (
          <div className="tablewrap"><table>
            <thead><tr>
              <th>Customer</th><th>First seen</th>
              <th className="num">Pieces</th><th className="num">Credits</th>
              <th className="num">Spent</th><th className="num">Prints</th><th></th>
            </tr></thead>
            <tbody>
              {rows.map(p => {
                const issues = issuesBy.get(p.owner_key) ?? []
                const worst = issues.slice().sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])[0]
                const isOpen = open === p.owner_key
                return (
                  <FragmentRow key={p.owner_key}>
                    <tr className="cust-row" onClick={() => setOpen(isOpen ? null : p.owner_key)} aria-expanded={isOpen}>
                      <td>{p.email || <span className="mono">{p.owner_key.slice(0, 10)}…</span>}</td>
                      <td>{shortDate(p.first_seen)}</td>
                      <td className="num">{num(p.pieces)}</td>
                      <td className="num">{num(p.credits)}</td>
                      <td className="num">{money(p.spent_cents)}</td>
                      <td className="num">{num(p.prints)}</td>
                      <td>{worst && <SeverityPill s={worst.severity} />}</td>
                    </tr>
                    {isOpen && (
                      <tr className="cust-detail"><td colSpan={7}>
                        <dl>
                          <div><dt>Account</dt><dd className="mono" style={{ fontWeight: 500 }}>{p.owner_key}</dd></div>
                          <div><dt>Purchases</dt><dd>{num(p.purchases)} · {money(p.spent_cents)}</dd></div>
                          <div><dt>Artwork saved</dt><dd>{num(p.pieces)}</dd></div>
                          <div><dt>Prints ordered</dt><dd>{num(p.prints)}</dd></div>
                          <div><dt>Credits held</dt><dd>{num(p.credits)}</dd></div>
                          <div><dt>First seen</dt><dd>{shortDate(p.first_seen)}</dd></div>
                        </dl>
                        {issues.length > 0 && (
                          <div style={{ marginTop: 14 }}>
                            <div className="a-hint" style={{ marginBottom: 6 }}>Open issues for this customer</div>
                            {issues.map(i => <div key={i.key} style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6 }}><SeverityPill s={i.severity} /><span>{i.title}</span><span className="a-hint" suppressHydrationWarning>{formatAge(i.ageMinutes)}</span></div>)}
                          </div>
                        )}
                      </td></tr>
                    )}
                  </FragmentRow>
                )
              })}
            </tbody>
          </table></div>
        )}
      </div>
    </section>
  )
}

function FragmentRow({ children }: { children: React.ReactNode }) { return <>{children}</> }

/* ══════════ FULFILMENT ══════════ */

function Fulfilment({ d, attention, focus }: { d: PanelData; attention: Attention; focus: Focus }) {
  const f = d.fulfilment
  if (!f) return <Empty what="" />
  const status = (s: string) =>
    s === 'error' ? 'p-bad'
    : s === 'delivered' || s === 'shipped' ? 'p-ok'
    : s === 'cancelled' ? 'p-mute' : 'p-warn'
  const sevByOrder = new Map(attention.incidents.filter(i => i.key.startsWith('order:')).map(i => [i.key.slice(6), i]))
  const target = focus?.tab === 'fulfilment' ? focus.focus : undefined
  const missing = target?.startsWith('order-') && !f.recent.some(o => `order-${o.id}` === target)
    ? attention.incidents.find(i => `order-${i.key.slice(6)}` === target) : undefined

  return (
    <section>
      <PageHead title="Fulfilment" sub="Print orders, from payment to delivery" />
      <div className="grid g4">
        <Card label="Orders" value={num(f.orders)} sub="all time" />
        <Card label="In error" value={num(f.in_error)} sub={f.in_error ? 'status error: check payment before contacting the customer' : 'none'} />
        <Card label="Print revenue" value={money(f.retail_cents)}
              sub={f.wholesale_cents ? `less ${money(f.wholesale_cents)} lab cost` : 'lab cost recorded when live'} />
        <Card label="Margin" value={pct(f.margin_pct)} />
      </div>

      {missing && (
        <div className="banner warn"><div><b>That order is not among the 40 most recent shown below.</b> {missing.title} · {missing.customer ?? 'unknown customer'} · order {missing.refs[0]?.value}.</div></div>
      )}

      <div className="panel">
        <div className="panelhead"><h2>Orders</h2><span className="readonly">Latest 40</span></div>
        {f.recent.length === 0 ? <div className="empty">No print orders yet.</div> : (
          <div className="tablewrap"><table>
            <thead><tr>
              <th>Order</th><th>Placed</th><th>Customer</th>
              <th className="num">Total</th><th>Status</th><th></th>
            </tr></thead>
            <tbody>
              {f.recent.map(o => {
                const inc = sevByOrder.get(o.id)
                return (
                  <tr key={o.id} id={`order-${o.id}`} className={target === `order-${o.id}` ? 'focus' : undefined}>
                    <td className="mono">{(o.prodigi_order_id || o.id).slice(0, 10)}…</td>
                    <td>{new Date(o.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
                    <td>{o.customer_email}</td>
                    <td className="num">{money(o.retail_total_cents)}</td>
                    <td><span className={`pill ${status(o.status)}`}>{o.status.replace('_', ' ')}</span>{inc && <> <SeverityPill s={inc.severity} /></>}</td>
                    <td>{o.tracking_url
                      ? <a className="btn ghost small" href={o.tracking_url} target="_blank" rel="noreferrer">Track</a>
                      : o.error_message ? <span className="err">{o.error_message.slice(0, 60)}</span> : null}</td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        )}
        {f.in_error > 0 && (
          <Note>
            {f.in_error} {f.in_error === 1 ? 'order has' : 'orders have'} status error. Whether the customer was charged is
            confirmed in <b>Needs attention</b> on Overview, which checks the payment record. This table shows status only.
          </Note>
        )}
      </div>

      <PrintAssets />
    </section>
  )
}

/* ══════════ HEALTH ══════════ */

function Health({ d, attention, go, focus }: { d: PanelData; attention: Attention; go: GoTo; focus: Focus }) {
  const h = d.health
  const [all, setAll] = useState(false)
  if (!h) return <Empty what="" />
  const maxS = Math.max(...h.hourly.map(x => x.avg_s), 1)
  const { critical, warning } = attention.counts
  const state = critical > 0 ? { cls: 'bad', head: 'Customers are affected', body: `${critical} critical ${critical === 1 ? 'issue needs' : 'issues need'} attention now.` }
    : warning > 0 || h.open_incidents > 0 ? { cls: 'warn', head: 'Warnings to review', body: 'Nothing is confirmed to be failing for a paying customer, but some items need a look.' }
    : { cls: 'ok', head: 'Operating normally', body: 'No open incidents and nothing needs attention.' }
  const shown = all ? h.incidents : h.incidents.slice(0, 5)
  const target = focus?.tab === 'health' ? focus.focus : undefined

  return (
    <section>
      <PageHead title="Health" sub="Is the engine working, and is any customer affected?" />
      <div className={`banner ${state.cls}`}>
        <div><b>{state.head}.</b> {state.body}{' '}
          {(critical > 0 || warning > 0) && <button type="button" className="btn small" style={{ marginLeft: 6 }} onClick={() => go({ tab: 'overview', focus: 'needs-attention' })}>See Needs attention</button>}
        </div>
      </div>

      <div className="grid g4">
        <Card label="Typical craft time" value={secs(h.median_ms)} sub="median" />
        <Card label="Slowest 1 in 20" value={secs(h.p95_ms)} sub="95th percentile" />
        <Card label="Failure rate" value={pct(h.failure_pct)} sub={`Portraits renders, last ${h.days} days`} />
        <Card label="Open incidents" value={num(h.open_incidents)} sub="logged system errors" />
      </div>

      <div className="panel">
        <div className="panelhead"><h2>Craft time through the day</h2><span className="readonly">Hour, UTC · Portraits renders</span></div>
        {h.hourly.length === 0 ? <Empty what="" /> : (
          <div className="hours">
            {h.hourly.map(x => (
              <div className="hcol" key={x.hour} title={`${x.hour}:00 — ${x.avg_s}s over ${x.n} renders`}>
                <div className="hbar" style={{ height: `${Math.max(3, (x.avg_s / maxS) * 100)}%` }} />
                <span className="hl">{String(x.hour).padStart(2, '0')}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panelhead"><h2>Open incidents</h2><span className="readonly">{num(h.incidents.length)} shown</span></div>
        {h.incidents.length === 0 ? (
          <div className="empty good">Nothing has failed. Logged incidents appear here.</div>
        ) : shown.map(i => {
          const sev = i.severity === 'fatal' || i.severity === 'error' ? 'warning' : 'info'
          return (
            <div className={`incident sev-${sev}${target === `inc-${i.incident_id}` ? ' focus' : ''}`} key={i.incident_id} id={`inc-${i.incident_id}`}>
              <div className="top">
                <span className={`pill ${sev === 'warning' ? 'p-warn' : 'p-info'}`}>{i.severity}</span>
                <span className="pill p-mute">{i.surface}</span>
                <span className="id">{i.incident_id}{i.count > 1 ? ` · ×${i.count}` : ''}</span>
                <span className="a-hint">{i.status}</span>
              </div>
              <div className="sum">{i.summary}</div>
              <div className="meta">
                {i.component} · first {new Date(i.first_seen).toLocaleString('en-GB')} ·
                last {new Date(i.last_seen).toLocaleString('en-GB')}
              </div>
              <div className="acts">
                <button className="btn small" onClick={() => copyIncident(i.incident_id)}>Copy for Claude</button>
              </div>
            </div>
          )
        })}
        {h.incidents.length > 5 && <div style={{ marginTop: 12 }}><button type="button" className="btn ghost small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${h.incidents.length}`}</button></div>}
        <Note>
          Incidents are written to <code>logs/incidents/</code> too, so Claude
          Code can read them straight from the repo. A logged incident is a system error; it is rated Critical on Overview only when a
          paying customer is verifiably affected.
        </Note>
      </div>
    </section>
  )
}

async function copyIncident(id: string) {
  try {
    const res = await fetch(`/api/admin/incidents/${id}`)
    const text = await res.text()
    await navigator.clipboard.writeText(text)
    alert('Copied. Paste it into a chat with Claude.')
  } catch {
    alert('Could not copy. The incident is also in logs/incidents/.')
  }
}

/* ══════════ ENVIRONMENT ══════════ */

function EnvBanner({ info }: { info: AdminEnvInfo }) {
  const prod = info.env === 'production'
  const label = prod ? 'Production' : info.env === 'preview' ? 'Preview' : 'Local'
  const db = info.database ? ` · database ${info.database}` : ''
  const sess = info.sessions === 'flag_on_migration_missing' ? ' · SECURE SESSIONS NOT ACTIVE: migration 063 is not installed'
    : info.sessions === 'active' ? ' · secure sessions on' : ''
  let msg: string, tone: 'ok' | 'bad' | 'warn'
  if (prod) {
    msg = `Production${db}${sess}`; tone = 'ok'
  } else if (info.writesAllowed) {
    msg = `${label}${db}${sess} · this uses the live Production data and settings changes are ENABLED by override`; tone = 'bad'
  } else {
    msg = `${label}${db}${sess} · live Production data, settings are read-only here`; tone = 'warn'
  }
  return (
    <div role="status" data-testid="env-banner" data-env={info.env} className={`envbar ${tone}`}>{msg}</div>
  )
}

/* ══════════ CONTROLS ══════════ */

type Msg = { kind: 'ok' | 'bad'; text: string } | null

function Controls({ d, adminEnv, env }: { d: PanelData; adminEnv?: AdminEnvInfo; env: string }) {
  const c = d.controls
  const [rows, setRows] = useState(c?.qa_settings ?? [])
  const [flags, setFlags] = useState(c?.flags ?? [])
  const [saving, setSaving] = useState<string | null>(null)
  const [msg, setMsg] = useState<Record<string, Msg>>({})
  const [flagMsg, setFlagMsg] = useState<Msg>(null)

  if (!c) return <Empty what="" />

  const failText = (status: number) => status === 403 ? 'Settings are read-only in this environment. Nothing was changed.' : 'Save failed. Nothing was changed.'

  async function saveSeries(series: string) {
    const row = rows.find(r => r.series === series)
    if (!row) return
    setSaving(series); setMsg(m => ({ ...m, [series]: null }))
    const res = await fetch('/api/admin/settings', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'qa', ...row }),
    })
    setSaving(null)
    setMsg(m => ({ ...m, [series]: res.ok ? { kind: 'ok', text: `Saved at ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. Takes effect on the next upload.` } : { kind: 'bad', text: failText(res.status) } }))
  }

  async function saveFlag(owner_key: string, fulfilment: boolean) {
    setFlags(f => f.map(x => x.owner_key === owner_key ? { ...x, fulfilment } : x)); setFlagMsg(null)
    const res = await fetch('/api/admin/settings', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'flag', owner_key, fulfilment }),
    })
    if (!res.ok) {
      setFlags(f => f.map(x => x.owner_key === owner_key ? { ...x, fulfilment: !fulfilment } : x))
      setFlagMsg({ kind: 'bad', text: failText(res.status) })
    } else setFlagMsg({ kind: 'ok', text: `Saved. ${fulfilment ? 'Prints will now be sent to the lab' : 'Prints will no longer be sent to the lab'} for that account.` })
  }

  const set = (series: string, key: 'source_strictness' | 'render_strictness' | 'qa_enabled', v: number | boolean) =>
    setRows(r => r.map(x => x.series === series ? { ...x, [key]: v } : x))

  return (
    <section>
      <PageHead title="Controls" sub="Operational settings you can change, and read-only information about what is running" />
      <div className="grid g2">
        <div className="stack">
          <div className="pagehead"><h2 style={{ fontSize: 15 }}>Operational controls</h2><span className="sub">Changes apply to live traffic</span></div>
          {rows.map(r => (
            <div className="panel" key={r.series}>
              <div className="panelhead">
                <h2>{r.series}</h2>
                <span className={`pill ${r.qa_enabled ? 'p-ok' : 'p-warn'}`}>{r.qa_enabled ? 'Quality check on' : 'Quality check off'}</span>
                <span className="readonly">Live</span>
              </div>

              <div className="ctrl">
                <div className="ctrl-head"><span className="t">How fussy about the photograph</span></div>
                <div className="desc">Higher turns away more source photos before crafting. At 1, almost nothing is refused.</div>
                <div className="sliderow">
                  <input type="range" min={1} max={10} value={r.source_strictness} aria-label={`${r.series}: source photo strictness`}
                    onChange={e => set(r.series, 'source_strictness', Number(e.target.value))} />
                  <span className="sval">{r.source_strictness}</span>
                </div>
              </div>

              <div className="ctrl">
                <div className="ctrl-head"><span className="t">How fussy about the likeness</span></div>
                <div className="desc">Higher retries more renders before accepting one. Costs more and takes longer.</div>
                <div className="sliderow">
                  <input type="range" min={1} max={10} value={r.render_strictness} aria-label={`${r.series}: likeness strictness`}
                    onChange={e => set(r.series, 'render_strictness', Number(e.target.value))} />
                  <span className="sval">{r.render_strictness}</span>
                </div>
              </div>

              <div className="ctrl">
                <div className="ctrl-head"><span className="t">Checking on</span></div>
                <div className="desc">Off means every render ships without being scored.</div>
                <label className="toggle">
                  <input type="checkbox" checked={r.qa_enabled}
                    onChange={e => set(r.series, 'qa_enabled', e.target.checked)} />
                  <span className="switch" />{r.qa_enabled ? 'On' : 'Off'}
                </label>
              </div>

              <div className="saverow">
                <button className="btn" disabled={saving === r.series}
                  onClick={() => saveSeries(r.series)}>
                  {saving === r.series ? 'Saving…' : `Save ${r.series}`}
                </button>
                {msg[r.series]
                  ? <span className={`status ${msg[r.series]!.kind}`} role="status">{msg[r.series]!.text}</span>
                  : <span className="sublabel">Takes effect on the next upload. No deploy.</span>}
              </div>
            </div>
          ))}
        </div>

        <div className="stack">
          <div className="pagehead"><h2 style={{ fontSize: 15 }}>Fulfilment access</h2><span className="sub">Changes apply to live traffic</span></div>
          <div className="panel">
            <div className="panelhead"><h2>Send to lab</h2></div>
            <div className="desc">
              Prints only reach the lab for accounts switched on here.
              Environment is <code>{'PRODIGI_ENV'}</code>, changed in Vercel, not from this panel.
            </div>
            {flags.length === 0 ? <div className="empty">No accounts flagged yet.</div> : (
              <div className="tablewrap"><table>
                <thead><tr><th>Account</th><th className="num">Send to lab</th></tr></thead>
                <tbody>
                  {flags.map(f => (
                    <tr key={f.owner_key}>
                      <td className="mono">{f.owner_key.slice(0, 22)}{f.owner_key.length > 22 ? '…' : ''}</td>
                      <td className="num">
                        <label className="toggle">
                          <input type="checkbox" checked={f.fulfilment} aria-label={`Send prints to the lab for ${f.owner_key.slice(0, 22)}`}
                            onChange={e => saveFlag(f.owner_key, e.target.checked)} />
                          <span className="switch" />
                        </label>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            {flagMsg && <div className={`status ${flagMsg.kind}`} role="status" style={{ marginTop: 12 }}>{flagMsg.text}</div>}
          </div>

          <div className="pagehead"><h2 style={{ fontSize: 15 }}>Information</h2><span className="sub">Read only</span></div>
          <div className="panel">
            <div className="panelhead"><h2>Environment and security</h2><span className="readonly">Read only</span></div>
            <dl className="kv">
              <dt>Print provider</dt><dd>Prodigi {env}</dd>
              {adminEnv && <><dt>Admin environment</dt><dd>{adminEnv.env}</dd>
                <dt>Database</dt><dd>{adminEnv.database ?? 'Not shown'}</dd>
                <dt>Settings changes</dt><dd>{adminEnv.writesAllowed ? 'Allowed' : 'Read-only here'}</dd>
                <dt>Secure sessions</dt><dd>{adminEnv.sessions === 'active' ? 'On' : adminEnv.sessions === 'flag_on_migration_missing' ? 'Not active (migration 063 missing)' : 'Off'}</dd></>}
            </dl>
          </div>

          <div className="panel">
            <div className="panelhead"><h2>Prompts</h2><span className="readonly">Read only</span></div>
            <div className="desc">
              Shown so you can confirm what is running. Changing a prompt happens
              in the engine, never here.
            </div>
            {c.prompts.length === 0 ? <Empty what="" /> : (
              <div className="tablewrap"><table>
                <thead><tr><th>Engine</th><th>Active since</th><th className="num">Score</th></tr></thead>
                <tbody>
                  {c.prompts.map(p => (
                    <tr key={p.engine_id}>
                      <td>{p.engine_id}</td>
                      <td>{shortDate(p.created_at)}</td>
                      <td className="num">{p.score ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
