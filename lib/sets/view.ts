// lib/sets/view.ts
// The public shape of the Sets: the catalog and every reward for anyone (discovery is open), plus progress for a signed-in customer.
import { womanVariantOf } from '@/lib/v1/portraits/effect-registry'
import { SETS, type EditionKey } from './catalog'
import { OFFERED_EFFECTS } from './effects'
import { computeProgress, type EditionProgress } from './progress'
import { publicReward, rewardFor, type Redemption } from './rewards'

const SERIES_LABEL: Record<EditionKey, string> = { portraits: 'Portraits', pets: 'Pets', groups: 'Groups', cross: 'Cross-Series' }

export function setsView(progress: EditionProgress[] | null, redemptions: Redemption[] = []) {
  const mine = progress ?? computeProgress([])
  return SETS.map(set => {
    const reward = rewardFor(set.id)!
    return {
      id: set.id, name: set.name, line: set.line, enamel: set.enamel,
      reward: { effectId: reward.effectId, name: reward.name, art: reward.art, description: reward.description },
      editions: set.editions.map(e => {
        const p = mine.find(x => x.setId === set.id && x.edition === e.edition)!
        const earned = progress ? p.earned : false
        return {
          edition: e.edition, series: SERIES_LABEL[e.edition], status: e.status, required: e.required,
          count: progress ? p.count : 0, earned, earnedAt: progress ? p.earnedAt : null,
          effects: e.families.map(f => {
            const offered = f.ids.map(id => OFFERED_EFFECTS[`${e.edition}:${id}`]).find(Boolean)
            /* every stored effect id that fills this slot, including the woman variants of a Portraits effect (progress folds them the same way) */
            const match = e.edition === 'portraits' ? f.ids.flatMap(id => [id, womanVariantOf(id)].filter((x): x is string => !!x)) : f.ids
            return { key: f.key, ids: f.ids, match, concept: f.concept, label: f.concept, art: offered?.art ?? null, world: offered?.world ?? null, collected: !!progress && p.collected.includes(f.key) }
          }),
          awaiting: 0,
          reward: publicReward(set.id, e.edition, earned, progress ? redemptions : []),
        }
      }),
    }
  })
}
