// lib/sets/progress.ts
// Pure progress rules. No database, no network.
import { tileOfVariant } from '@/lib/v1/portraits/effect-registry'
import { SETS, type Edition, type EditionKey, type SetDefinition, type SetSeries } from './catalog'

/** A successfully completed artwork. Only these ever advance a set. */
export interface Completion { series: SetSeries; effectId: string }
/** A slot already recorded for this customer: progress survives the artwork's retention period. */
export interface RecordedSlot { setId: string; edition: EditionKey; family: string }
export interface RecordedAward { setId: string; edition: EditionKey; earnedAt: string }

export interface EditionProgress {
  setId: string; edition: EditionKey; status: Edition['status']; required: number
  collected: string[]; count: number; earned: boolean; earnedAt: string | null
}

/** Gender variants are one effect: the registry names the tile each variant sits behind. */
export function effectFamily(series: SetSeries, effectId: string): string {
  return series === 'portraits' ? tileOfVariant(effectId) ?? effectId : effectId
}

export function qualifyingFamilies(edition: Edition, completions: Completion[]): string[] {
  const done = new Set<string>()
  for (const c of completions) {
    if (edition.edition === 'cross') { done.add(c.series); continue }
    if (c.series !== edition.edition) continue
    done.add(effectFamily(c.series, c.effectId))
  }
  return edition.families.filter(f => edition.edition === 'cross' ? done.has(f.key) : f.ids.some(id => done.has(id))).map(f => f.key)
}

/**
 * Progress for every edition. Repeats never count twice (slots are a set), one artwork may fill slots in several sets, only a `ready` edition can be earned,
 * and a recorded award stays earned even if the catalog later changes or the artwork is gone.
 */
export function computeProgress(completions: Completion[], recorded: RecordedSlot[] = [], awards: RecordedAward[] = [], sets: SetDefinition[] = SETS): EditionProgress[] {
  return sets.flatMap(set => set.editions.map(edition => {
    const known = new Set(edition.families.map(f => f.key))
    const collected = [...new Set([
      ...qualifyingFamilies(edition, completions),
      ...recorded.filter(r => r.setId === set.id && r.edition === edition.edition && known.has(r.family)).map(r => r.family),
    ])]
    const award = awards.find(a => a.setId === set.id && a.edition === edition.edition)
    const earned = !!award || (edition.status === 'ready' && collected.length >= edition.required)
    return {
      setId: set.id, edition: edition.edition, status: edition.status, required: edition.required, collected,
      count: earned ? edition.required : Math.min(collected.length, edition.required), earned, earnedAt: award?.earnedAt ?? null,
    }
  }))
}
