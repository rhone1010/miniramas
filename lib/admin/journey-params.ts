// lib/admin/journey-params.ts
//
// Strict parsing of the explorer's query string. Pure: no database, no request object. Everything that
// reaches SQL has passed through here: a fixed set of values, or a short pattern-checked string. The SQL
// functions also receive these as bound parameters, never concatenated into text.

import type { JourneyFilters, JourneyConstraint } from './journey-types'

const DAYS = [1, 7, 30, 90, 365] as const
const DEVICES = ['all', 'mobile', 'desktop', 'tablet', 'unknown'] as const
const SERIES = ['all', 'portraits', 'pets', 'groups', 'wallpapers'] as const
const SOURCE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const LABEL_MAX = 160

export type ParsedJourneyQuery = { filters: JourneyFilters; where: JourneyConstraint[]; /** 'table' skips the tree: used when only the selection changed. */ parts: 'both' | 'table' }
export type ParseResult = { ok: true; value: ParsedJourneyQuery } | { ok: false; field: string }

export function parseJourneyQuery(sp: URLSearchParams): ParseResult {
  const daysRaw = sp.get('days')
  const days = daysRaw === null ? 7 : Number(daysRaw)
  if (!(DAYS as readonly number[]).includes(days)) return { ok: false, field: 'days' }

  const device = sp.get('device') ?? 'all'
  if (!(DEVICES as readonly string[]).includes(device)) return { ok: false, field: 'device' }

  const series = sp.get('series') ?? 'all'
  if (!(SERIES as readonly string[]).includes(series)) return { ok: false, field: 'series' }

  const sourceRaw = (sp.get('source') ?? 'all').toLowerCase()
  if (sourceRaw !== 'all' && !SOURCE.test(sourceRaw)) return { ok: false, field: 'source' }

  const where: JourneyConstraint[] = []
  const w = sp.get('where')
  if (w) {
    let parsed: unknown
    try { parsed = JSON.parse(w) } catch { return { ok: false, field: 'where' } }
    if (!Array.isArray(parsed) || parsed.length > 5) return { ok: false, field: 'where' }
    const seen = new Set<number>()
    for (const c of parsed) {
      const pos = (c as { pos?: unknown })?.pos, label = (c as { label?: unknown })?.label
      if (!Number.isInteger(pos) || (pos as number) < 1 || (pos as number) > 5 || seen.has(pos as number)) return { ok: false, field: 'where' }
      if (typeof label !== 'string' || !label || label.length > LABEL_MAX || /[\u0000-\u001f]/.test(label)) return { ok: false, field: 'where' }
      seen.add(pos as number)
      where.push({ pos: pos as number, label })
    }
  }
  const parts = sp.get('parts') ?? 'both'
  if (parts !== 'both' && parts !== 'table') return { ok: false, field: 'parts' }
  return { ok: true, value: { parts, filters: { days: days as JourneyFilters['days'], device: device as JourneyFilters['device'], series: series as JourneyFilters['series'], source: sourceRaw }, where } }
}

/** The inverse, for the client. */
export function journeyQueryString(filters: JourneyFilters, where: JourneyConstraint[], parts: 'both' | 'table' = 'both'): string {
  const sp = new URLSearchParams({ days: String(filters.days), device: filters.device, series: filters.series, source: filters.source })
  if (parts === 'table') sp.set('parts', 'table')
  if (where.length) sp.set('where', JSON.stringify(where))
  return sp.toString()
}
