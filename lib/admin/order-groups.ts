// lib/admin/order-groups.ts
//
// Fulfilment orders as Month -> Week -> Day -> orders. Pure and deterministic: dates are grouped in ONE fixed business time zone
// (the same one the Live activity "By day" table uses), so the server and the browser always agree and an order placed at 8 pm Pacific
// belongs to that day, not to the next UTC day.
//
// Money: a period's total is the sum of RETAIL totals of orders with a recorded payment (paid_at) that are not cancelled. When the
// list does not carry paid_at at all (the original 40-row answer), totals are unknown and are reported as null, never as zero.

export const ADMIN_TZ = 'America/Los_Angeles'
export const ADMIN_TZ_LABEL = 'Pacific time'

export type OrderFilter = 'all' | 'needs_action' | 'awaiting_artwork' | 'in_production' | 'shipped'
export const ORDER_FILTERS: Array<[OrderFilter, string]> = [
  ['all', 'All'], ['needs_action', 'Needs action'], ['awaiting_artwork', 'Awaiting artwork'], ['in_production', 'In production'], ['shipped', 'Shipped'],
]

export type GroupableOrder = {
  id: string; status: string; created_at: string
  customer_email?: string | null; prodigi_order_id?: string | null
  retail_total_cents?: number | null
  /** undefined = this list does not say; null = not paid. */
  paid_at?: string | null
}

export type Totals = { count: number; paidCents: number | null; exceptions: number }
export type DayGroup<T> = Totals & { key: string; label: string; orders: T[] }
export type WeekGroup<T> = Totals & { key: string; label: string; days: Array<DayGroup<T>> }
export type MonthGroup<T> = Totals & { key: string; label: string; weeks: Array<WeekGroup<T>> }

const fmtKey = new Intl.DateTimeFormat('en-CA', { timeZone: ADMIN_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })

/** 'YYYY-MM-DD' of an instant in the business time zone. */
export function dayKey(iso: string): string {
  const t = Date.parse(iso)
  return Number.isFinite(t) ? fmtKey.format(new Date(t)) : 'unknown'
}

const parseKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) }
const toKey = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Monday of the week containing a day key. */
export function weekStartKey(day: string): string {
  const ms = parseKey(day)
  const dow = (new Date(ms).getUTCDay() + 6) % 7    // Monday = 0
  return toKey(ms - dow * 86_400_000)
}

export const monthKeyOf = (day: string) => day.slice(0, 7)

const fmtUtc = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts })
const monthLabelFmt = fmtUtc({ month: 'long', year: 'numeric' })
const dayLabelFmt = fmtUtc({ weekday: 'short', day: 'numeric', month: 'short' })
const weekLabelFmt = fmtUtc({ day: 'numeric', month: 'short' })
export const monthLabel = (m: string) => monthLabelFmt.format(new Date(parseKey(`${m}-01`)))
export const dayLabel = (d: string) => dayLabelFmt.format(new Date(parseKey(d)))
export const weekLabel = (w: string) => `Week of ${weekLabelFmt.format(new Date(parseKey(w)))}`

export type Severityish = 'critical' | 'warning' | 'info'

/** An order "needs action" when it is in error or held, or an open Critical/Warning incident is raised for it. */
export function needsAction(o: Pick<GroupableOrder, 'id' | 'status'>, incidentSeverity: ReadonlyMap<string, Severityish>): boolean {
  if (o.status === 'error' || o.status === 'withheld') return true
  const s = incidentSeverity.get(o.id)
  return s === 'critical' || s === 'warning'
}

export function matchesFilter(o: Pick<GroupableOrder, 'id' | 'status'>, f: OrderFilter, incidentSeverity: ReadonlyMap<string, Severityish>): boolean {
  switch (f) {
    case 'all': return true
    case 'needs_action': return needsAction(o, incidentSeverity)
    case 'awaiting_artwork': return o.status === 'awaiting_artwork'
    case 'in_production': return o.status === 'placed' || o.status === 'in_production'
    case 'shipped': return o.status === 'shipped' || o.status === 'delivered'
  }
}

export function matchesQuery(o: GroupableOrder, query: string): boolean {
  const n = query.trim().toLowerCase()
  if (!n) return true
  return [o.customer_email, o.id, o.prodigi_order_id, o.status.replace('_', ' '), o.status].some(v => (v ?? '').toLowerCase().includes(n))
}

const isPaidCounted = (o: GroupableOrder) => !!o.paid_at && o.status !== 'cancelled'

function totalsOf(orders: GroupableOrder[], moneyKnown: boolean, incidentSeverity: ReadonlyMap<string, Severityish>): Totals {
  return {
    count: orders.length,
    paidCents: moneyKnown ? orders.filter(isPaidCounted).reduce((s, o) => s + (o.retail_total_cents ?? 0), 0) : null,
    exceptions: orders.filter(o => needsAction(o, incidentSeverity)).length,
  }
}

export function groupOrders<T extends GroupableOrder>(
  orders: T[],
  opts: { filter: OrderFilter; query: string; incidentSeverity: ReadonlyMap<string, Severityish> },
): { months: Array<MonthGroup<T>>; /** Orders whose date could not be read: kept visible, outside the calendar. */ undated: T[]; matched: number; total: number; moneyKnown: boolean } {
  const moneyKnown = orders.length > 0 && orders.every(o => o.paid_at !== undefined)
  const kept = orders.filter(o => matchesFilter(o, opts.filter, opts.incidentSeverity) && matchesQuery(o, opts.query))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id))

  const byDay = new Map<string, T[]>()
  const undated: T[] = []
  for (const o of kept) { const k = dayKey(o.created_at); if (k === 'unknown') undated.push(o); else (byDay.get(k) ?? byDay.set(k, []).get(k)!).push(o) }

  const dayKeys = [...byDay.keys()].sort().reverse()
  const months = new Map<string, Map<string, string[]>>()
  for (const dk of dayKeys) {
    const mk = monthKeyOf(dk), wk = weekStartKey(dk)
    const wm = months.get(mk) ?? months.set(mk, new Map()).get(mk)!
    ;(wm.get(wk) ?? wm.set(wk, []).get(wk)!).push(dk)
  }

  const out: Array<MonthGroup<T>> = []
  for (const [mk, wm] of months) {
    const weeks: Array<WeekGroup<T>> = []
    for (const [wk, dks] of wm) {
      const days: Array<DayGroup<T>> = dks.map(dk => ({ key: dk, label: dayLabel(dk), orders: byDay.get(dk)!, ...totalsOf(byDay.get(dk)!, moneyKnown, opts.incidentSeverity) }))
      const all = days.flatMap(d => d.orders)
      weeks.push({ key: wk, label: weekLabel(wk), days, ...totalsOf(all, moneyKnown, opts.incidentSeverity) })
    }
    const all = weeks.flatMap(w => w.days.flatMap(d => d.orders))
    out.push({ key: mk, label: monthLabel(mk), weeks, ...totalsOf(all, moneyKnown, opts.incidentSeverity) })
  }
  return { months: out, undated, matched: kept.length, total: orders.length, moneyKnown }
}

/**
 * Which groups start expanded: recent periods open, older ones closed. The newest month and the two newest weeks (with their days)
 * are open. While a filter or search is active everything that matched is open, because the point is to see the matches.
 */
export function defaultExpanded<T>(months: Array<MonthGroup<T>>, searching: boolean): Set<string> {
  const open = new Set<string>()
  let weekIndex = 0
  months.forEach((m, mi) => {
    if (searching || mi === 0) open.add(`m:${m.key}`)
    for (const w of m.weeks) {
      const recent = weekIndex < 2
      weekIndex++
      if (searching || recent) { open.add(`w:${w.key}`); for (const d of w.days) open.add(`d:${d.key}`) }
    }
  })
  return open
}
