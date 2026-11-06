// lib/admin/funnel.ts
//
// Conversion between RECORDED stages. Missing tracking is never zero:
//   * a stage whose event has never been recorded is 'not_tracked' and has no number;
//   * when tracking cannot be confirmed (the evidence function is not installed) a 0 is 'unknown', not a real zero;
//   * a step rate is calculated only when both stages were recorded, the earlier one is above zero, and there are enough sessions
//     for a percentage to mean anything. It is measured against the nearest EARLIER recorded stage and says which one.
// Pure so the rules are tested.

export type FunnelStageDef = { key: 'visited' | 'series' | 'uploaded' | 'chose' | 'checkout' | 'paid'; label: string; event: string }

export const FUNNEL_STAGES: FunnelStageDef[] = [
  { key: 'visited',  label: 'Sessions started',  event: 'session_start' },
  { key: 'series',   label: 'Opened a Series',   event: 'series_view' },
  { key: 'uploaded', label: 'Uploaded a photo',  event: 'upload_complete' },
  { key: 'chose',    label: 'Chose a finish',    event: 'effect_add' },
  { key: 'checkout', label: 'Reached checkout',  event: 'checkout_open' },
  { key: 'paid',     label: 'Paid',              event: 'purchase_complete' },
]
export const MIN_SESSIONS_FOR_PERCENT = 30

export type Availability = 'tracked' | 'not_tracked' | 'unknown'
export type FunnelCounts = Record<FunnelStageDef['key'], number>

export type FunnelRow = {
  key: FunnelStageDef['key']; label: string; event: string
  state: 'recorded' | 'not_tracked' | 'unknown'
  /** null unless recorded. */
  value: number | null
  /** Bar width, 0 to 100; 0 when there is no number. */
  widthPct: number
  /** Conversion from the nearest earlier recorded stage; null when it cannot be calculated honestly. */
  stepPct: number | null
  fromLabel: string | null
  /** Visitors lost since that earlier stage; null when stepPct is null. */
  lost: number | null
}

export function buildFunnel(f: FunnelCounts, avail: (event: string) => Availability, minSessions = MIN_SESSIONS_FOR_PERCENT): { rows: FunnelRow[]; showPct: boolean; top: number } {
  const top = f.visited
  const showPct = top >= minSessions
  const rows: FunnelRow[] = []
  let prev: FunnelRow | null = null
  for (const s of FUNNEL_STAGES) {
    const a = avail(s.event)
    const raw = f[s.key]
    const state: FunnelRow['state'] = a === 'not_tracked' ? 'not_tracked' : a === 'unknown' && raw === 0 ? 'unknown' : 'recorded'
    const value = state === 'recorded' ? raw : null
    let stepPct: number | null = null, fromLabel: string | null = null, lost: number | null = null
    if (state === 'recorded' && prev && prev.value != null && prev.value > 0 && showPct && value != null && value <= prev.value) {
      stepPct = Math.round((value / prev.value) * 1000) / 10
      fromLabel = prev.label
      lost = prev.value - value
    }
    const row: FunnelRow = {
      key: s.key, label: s.label, event: s.event, state, value,
      widthPct: value != null && top > 0 ? Math.min(100, Math.max(value > 0 ? 1 : 0, (value / top) * 100)) : 0,
      stepPct, fromLabel, lost,
    }
    rows.push(row)
    if (state === 'recorded') prev = row
  }
  return { rows, showPct, top }
}
