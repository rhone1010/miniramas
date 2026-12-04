// lib/sets/view.ts
// The public shape of the Sets: the catalog for anyone, plus progress for a signed-in customer. A reward is announced only once the owner has supplied it.
import { SETS, type EditionKey } from './catalog'
import { OFFERED_EFFECTS } from './effects'
import { computeProgress, type EditionProgress } from './progress'
import { publicReward } from './rewards'

const SERIES_LABEL: Record<EditionKey, string> = { portraits: 'Portraits', pets: 'Pets', groups: 'Groups', cross: 'Cross-Series' }

export function setsView(progress: EditionProgress[] | null) {
  const mine = progress ?? computeProgress([])
  return SETS.map(set => ({
    id: set.id, name: set.name, line: set.line, enamel: set.enamel,
    editions: set.editions.map(e => {
      const p = mine.find(x => x.setId === set.id && x.edition === e.edition)!
      return {
        edition: e.edition, series: SERIES_LABEL[e.edition], status: e.status, required: e.required,
        count: progress ? p.count : 0, earned: progress ? p.earned : false, earnedAt: progress ? p.earnedAt : null,
        effects: e.families.map(f => {
          const offered = f.ids.map(id => OFFERED_EFFECTS[`${e.edition}:${id}`]).find(Boolean)
          return { key: f.key, ids: f.ids, concept: f.concept === f.key ? offered?.label ?? f.concept : f.concept, label: offered?.label ?? f.concept, art: offered?.art ?? null, collected: !!progress && p.collected.includes(f.key) }
        }),
        awaiting: e.status === 'ready' ? 0 : e.required - e.families.length,
        reward: publicReward(set.id, e.edition, !!progress && p.earned),
      }
    }),
  }))
}
