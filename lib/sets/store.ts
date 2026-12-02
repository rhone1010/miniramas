// lib/sets/store.ts
// Server-side only. Progress comes from the customer's own finished artwork; the ledger (migration 074, not applied) keeps it after the artwork's retention ends.
// Without the ledger tables this reads only and writes nothing.
import { SERIES, type EditionKey, type SetSeries } from './catalog'
import { computeProgress, type Completion, type EditionProgress, type RecordedAward, type RecordedSlot } from './progress'

type Db = { from: (table: string) => any }
export interface SetsProgress { persisted: boolean; editions: EditionProgress[] }

const missingTable = (e: { code?: string } | null) => !!e && (e.code === '42P01' || e.code === 'PGRST205')

export async function readCompletions(db: Db, userId: string): Promise<Completion[]> {
  const owned = await db.from('portfolios').select('id, series').eq('user_id', userId)
  if (owned.error) throw new Error('sets_portfolios_unavailable')
  const series = new Map<string, SetSeries>((owned.data ?? []).filter((p: any) => SERIES.includes(p.series)).map((p: any) => [p.id, p.series]))
  const ids = [...series.keys()]
  const out: Completion[] = []
  for (let i = 0; i < ids.length; i += 100) {
    const items = await db.from('portfolio_items').select('portfolio_id, preset').in('portfolio_id', ids.slice(i, i + 100)).eq('status', 'done')
    if (items.error) throw new Error('sets_items_unavailable')
    for (const item of items.data ?? []) out.push({ series: series.get(item.portfolio_id)!, effectId: item.preset })
  }
  return out
}

export async function setsProgress(db: Db, userId: string): Promise<SetsProgress> {
  const completions = await readCompletions(db, userId)
  const [slots, awards] = await Promise.all([
    db.from('set_progress').select('set_id, edition, family').eq('user_id', userId),
    db.from('set_awards').select('set_id, edition, earned_at').eq('user_id', userId),
  ])
  if (missingTable(slots.error) || missingTable(awards.error)) return { persisted: false, editions: computeProgress(completions) }
  if (slots.error || awards.error) throw new Error('sets_ledger_unavailable')
  const recorded: RecordedSlot[] = (slots.data ?? []).map((r: any) => ({ setId: r.set_id, edition: r.edition as EditionKey, family: r.family }))
  const held: RecordedAward[] = (awards.data ?? []).map((r: any) => ({ setId: r.set_id, edition: r.edition as EditionKey, earnedAt: r.earned_at }))
  const editions = computeProgress(completions, recorded, held)

  const had = new Set(recorded.map(r => `${r.setId}:${r.edition}:${r.family}`))
  const newSlots = editions.flatMap(e => e.collected.filter(family => !had.has(`${e.setId}:${e.edition}:${family}`)).map(family => ({ user_id: userId, set_id: e.setId, edition: e.edition, family })))
  const newAwards = editions.filter(e => e.earned && !e.earnedAt).map(e => ({ user_id: userId, set_id: e.setId, edition: e.edition }))
  if (newSlots.length) {
    const w = await db.from('set_progress').upsert(newSlots, { onConflict: 'user_id,set_id,edition,family', ignoreDuplicates: true })
    if (w.error) throw new Error('sets_progress_write_failed')
  }
  if (newAwards.length) {
    const w = await db.from('set_awards').upsert(newAwards, { onConflict: 'user_id,set_id,edition', ignoreDuplicates: true })
    if (w.error) throw new Error('sets_award_write_failed')
  }
  return { persisted: true, editions }
}
