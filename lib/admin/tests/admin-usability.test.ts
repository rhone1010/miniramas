// Chronological order hierarchy and the honest conversion funnel.
import { describe, it, expect } from 'vitest'
import { dayKey, weekStartKey, groupOrders, defaultExpanded, matchesFilter, needsAction, type GroupableOrder, type Severityish } from '../order-groups'
import { buildFunnel, FUNNEL_STAGES, type FunnelCounts } from '../funnel'

const o = (id: string, iso: string, status = 'placed', cents = 1000, paid: string | null | undefined = iso, email = `${id}@x.com`): GroupableOrder =>
  ({ id, status, created_at: iso, retail_total_cents: cents, paid_at: paid, customer_email: email, prodigi_order_id: null })
const NONE = new Map<string, Severityish>()
const run = (orders: GroupableOrder[], filter: any = 'all', query = '', sev = NONE) => groupOrders(orders, { filter, query, incidentSeverity: sev })

describe('dates are grouped in the business time zone (Pacific), deterministically', () => {
  it('an order at 00:41 UTC on 7 Aug belongs to 6 Aug Pacific, not 7 Aug', () => {
    expect(dayKey('2026-08-07T00:41:33Z')).toBe('2026-08-06')
    expect(dayKey('2026-08-07T09:00:00Z')).toBe('2026-08-07')
  })
  it('a week starts on Monday and a Sunday belongs to the week before', () => {
    expect(weekStartKey('2026-11-06')).toBe('2026-11-02')   // Friday
    expect(weekStartKey('2026-11-08')).toBe('2026-11-02')   // Sunday
    expect(weekStartKey('2026-11-09')).toBe('2026-11-09')   // Monday
    expect(weekStartKey('2026-11-01')).toBe('2026-10-26')   // month boundary: a week can straddle two months
  })
  it('a week that straddles two months is split by month so each total is right', () => {
    const g = run([o('a', '2026-10-30T20:00:00Z'), o('b', '2026-11-02T20:00:00Z')])
    expect(g.months.map(m => m.key)).toEqual(['2026-11', '2026-10'])
    expect(g.months.map(m => m.count)).toEqual([1, 1])
  })
  it('an unparseable date does not throw and the order is not lost: it is listed as undated', () => {
    const g = run([o('bad', 'not a date'), o('ok', '2026-11-05T18:00:00Z')])
    expect(g.undated.map(x => x.id)).toEqual(['bad']); expect(g.months).toHaveLength(1); expect(g.matched).toBe(2)
  })
})

describe('the hierarchy: Month -> Week -> Day -> orders, newest first, with counts, totals and exceptions', () => {
  const orders = [
    o('n1', '2026-11-05T18:00:00Z', 'placed', 3000), o('n2', '2026-11-05T19:00:00Z', 'error', 2000), o('n3', '2026-11-03T18:00:00Z', 'shipped', 1500),
    o('o1', '2026-10-14T18:00:00Z', 'placed', 5000), o('c1', '2026-11-04T18:00:00Z', 'cancelled', 9999), o('u1', '2026-11-04T19:00:00Z', 'created', 4000, null),
  ]
  const g = run(orders)
  it('groups and orders months, weeks, days newest first', () => {
    expect(g.months.map(m => m.key)).toEqual(['2026-11', '2026-10'])
    expect(g.months[0].weeks.map(w => w.key)).toEqual(['2026-11-02'])
    expect(g.months[0].weeks[0].days.map(d => d.key)).toEqual(['2026-11-05', '2026-11-04', '2026-11-03'])
    expect(g.months[0].weeks[0].days[0].orders.map(x => x.id)).toEqual(['n2', 'n1'])
  })
  it('totals count PAID, non-cancelled orders only; counts include everything', () => {
    const nov = g.months[0]
    expect(nov.count).toBe(5)
    expect(nov.paidCents).toBe(3000 + 2000 + 1500)          // cancelled (9999) and unpaid (4000) excluded
    expect(g.months[1].paidCents).toBe(5000)
  })
  it('an exception is an order in error or held; it is counted at every level', () => {
    expect(g.months[0].exceptions).toBe(1); expect(g.months[0].weeks[0].exceptions).toBe(1); expect(g.months[0].weeks[0].days[0].exceptions).toBe(1)
    expect(g.months[0].weeks[0].days[1].exceptions).toBe(0)
  })
  it('an open Critical/Warning incident makes an order an exception; Informational does not', () => {
    const sev = new Map<string, Severityish>([['n1', 'critical'], ['n3', 'info']])
    expect(needsAction({ id: 'n1', status: 'placed' }, sev)).toBe(true)
    expect(needsAction({ id: 'n3', status: 'shipped' }, sev)).toBe(false)
    expect(run(orders, 'all', '', sev).months[0].exceptions).toBe(2)
  })
  it('totals are UNKNOWN (null), never zero, when the list does not say who paid', () => {
    const { paid_at: _omit, ...noPaid } = o('x', '2026-11-05T18:00:00Z', 'placed', 3000)
    const g2 = run([noPaid])
    expect(g2.moneyKnown).toBe(false); expect(g2.months[0].paidCents).toBeNull(); expect(g2.months[0].count).toBe(1)
  })
  it('an empty list gives no groups', () => { expect(run([]).months).toEqual([]) })
})

describe('quick filters and search work inside the hierarchy', () => {
  const orders = [
    o('a', '2026-11-05T18:00:00Z', 'awaiting_artwork'), o('b', '2026-11-05T19:00:00Z', 'placed'), o('c', '2026-11-04T19:00:00Z', 'in_production'),
    o('d', '2026-10-01T19:00:00Z', 'shipped'), o('e', '2026-10-02T19:00:00Z', 'delivered'), o('f', '2026-09-02T19:00:00Z', 'error'), o('g', '2026-09-03T19:00:00Z', 'withheld'),
  ]
  const ids = (g: ReturnType<typeof run>) => g.months.flatMap(m => m.weeks.flatMap(w => w.days.flatMap(d => d.orders.map(x => x.id)))).sort()
  it('each quick filter selects the right orders', () => {
    expect(ids(run(orders, 'awaiting_artwork'))).toEqual(['a'])
    expect(ids(run(orders, 'in_production'))).toEqual(['b', 'c'])
    expect(ids(run(orders, 'shipped'))).toEqual(['d', 'e'])
    expect(ids(run(orders, 'needs_action'))).toEqual(['f', 'g'])
    expect(ids(run(orders, 'all'))).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  })
  it('periods with no matching order disappear, and counts/totals reflect only the matches', () => {
    const g = run(orders, 'shipped'); expect(g.months.map(m => m.key)).toEqual(['2026-10']); expect(g.months[0].count).toBe(2); expect(g.matched).toBe(2); expect(g.total).toBe(7)
  })
  it('search matches email, order id, provider id and status words, and combines with a filter', () => {
    const list = [o('abc-123', '2026-11-05T18:00:00Z', 'placed', 1, '2026-11-05T18:00:00Z', 'Jane@Example.com'), { ...o('zzz', '2026-11-05T18:00:00Z', 'placed'), prodigi_order_id: 'ORD-77' }, o('q', '2026-11-05T18:00:00Z', 'awaiting_artwork')]
    expect(ids(run(list, 'all', 'jane'))).toEqual(['abc-123']); expect(ids(run(list, 'all', 'ord-77'))).toEqual(['zzz'])
    expect(ids(run(list, 'all', 'awaiting'))).toEqual(['q']); expect(ids(run(list, 'in_production', 'jane'))).toEqual(['abc-123']); expect(ids(run(list, 'shipped', 'jane'))).toEqual([])
    expect(matchesFilter({ id: 'x', status: 'placed' }, 'in_production', NONE)).toBe(true)
  })
  it('while searching or filtering, every matching group starts open', () => {
    const g = run(orders, 'all', 'e')
    const open = defaultExpanded(g.months, true)
    for (const m of g.months) { expect(open.has(`m:${m.key}`)).toBe(true); for (const w of m.weeks) { expect(open.has(`w:${w.key}`)).toBe(true); for (const d of w.days) expect(open.has(`d:${d.key}`)).toBe(true) } }
  })
})

describe('default expansion: recent open, older closed', () => {
  const many: GroupableOrder[] = []
  for (let wk = 0; wk < 8; wk++) many.push(o(`w${wk}`, new Date(Date.UTC(2026, 10, 5) - wk * 7 * 86_400_000).toISOString()))
  const g = run(many); const open = defaultExpanded(g.months, false)
  it('only the newest month and the two newest weeks (with their days) are open', () => {
    const weeks = g.months.flatMap(m => m.weeks)
    expect(weeks.length).toBe(8)
    expect(weeks.slice(0, 2).every(w => open.has(`w:${w.key}`))).toBe(true)
    expect(weeks.slice(2).some(w => open.has(`w:${w.key}`))).toBe(false)
    expect(open.has(`m:${g.months[0].key}`)).toBe(true)
    expect(g.months.length).toBeGreaterThan(1); expect(open.has(`m:${g.months[g.months.length - 1].key}`)).toBe(false)
  })
})

describe('the conversion funnel never shows missing tracking as zero', () => {
  const C = (o: Partial<FunnelCounts> = {}): FunnelCounts => ({ visited: 100, series: 60, uploaded: 30, chose: 20, checkout: 5, paid: 2, ...o })
  const allTracked = () => 'tracked' as const
  it('every stage recorded: step rates are against the previous stage and name it', () => {
    const f = buildFunnel(C(), allTracked)
    expect(f.rows.map(r => r.stepPct)).toEqual([null, 60, 50, 66.7, 25, 40])
    expect(f.rows[2].fromLabel).toBe('Opened a Series'); expect(f.rows[2].lost).toBe(30)
  })
  it('a never-recorded stage has NO number, NO bar and NO rate; the next stage is measured against the last RECORDED one', () => {
    const f = buildFunnel(C({ uploaded: 0 }), e => (e === 'upload_complete' ? 'not_tracked' : 'tracked'))
    const up = f.rows.find(r => r.key === 'uploaded')!
    expect(up.state).toBe('not_tracked'); expect(up.value).toBeNull(); expect(up.widthPct).toBe(0); expect(up.stepPct).toBeNull()
    const chose = f.rows.find(r => r.key === 'chose')!
    expect(chose.fromLabel).toBe('Opened a Series'); expect(chose.stepPct).toBe(33.3)
  })
  it('a real zero stays a zero when tracking is confirmed', () => {
    const r = buildFunnel(C({ paid: 0 }), allTracked).rows.find(x => x.key === 'paid')!
    expect(r.state).toBe('recorded'); expect(r.value).toBe(0); expect(r.stepPct).toBe(0)
  })
  it('when tracking cannot be confirmed, a 0 is "unknown", not a zero; a positive count is still shown', () => {
    const f = buildFunnel(C({ checkout: 0, paid: 0 }), () => 'unknown')
    expect(f.rows.find(r => r.key === 'checkout')!.state).toBe('unknown'); expect(f.rows.find(r => r.key === 'checkout')!.value).toBeNull()
    expect(f.rows.find(r => r.key === 'series')!.value).toBe(60)
  })
  it('no rates below the minimum number of sessions', () => {
    const f = buildFunnel(C({ visited: 12, series: 6, uploaded: 3, chose: 2, checkout: 1, paid: 0 }), allTracked)
    expect(f.showPct).toBe(false); expect(f.rows.every(r => r.stepPct === null)).toBe(true); expect(f.rows[1].value).toBe(6)
  })
  it('no rate when the earlier stage is zero, or when a stage exceeds the one before it (events are not strictly nested)', () => {
    expect(buildFunnel(C({ series: 0, uploaded: 0 }), allTracked).rows.find(r => r.key === 'uploaded')!.stepPct).toBeNull()
    expect(buildFunnel(C({ series: 40, uploaded: 55 }), allTracked).rows.find(r => r.key === 'uploaded')!.stepPct).toBeNull()
  })
  it('lists the six stages in order with their event names', () => {
    expect(FUNNEL_STAGES.map(s => s.event)).toEqual(['session_start', 'series_view', 'upload_complete', 'effect_add', 'checkout_open', 'purchase_complete'])
  })
})
