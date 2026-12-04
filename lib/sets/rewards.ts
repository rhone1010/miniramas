// lib/sets/rewards.ts
// Exclusive rewards. The owner supplies them; none exist yet. Nothing here redeems or generates anything.
import { SETS, type EditionKey } from './catalog'
import type { EditionProgress } from './progress'

export interface Reward {
  /** The exclusive effect's id. It must not be an effect offered in the Studio: it is reachable only through its Set. */
  effectId: string
  setId: string
  edition: EditionKey
  name: string
  /** Shown before the Set is earned, unobscured. */
  art: string
  description: string
}

/** Empty until the owner supplies reward names, artwork and prompts. Prompts belong in the series engines, never here: this list reaches the browser. */
export const REWARDS: Reward[] = []

/** to_be_announced: nothing supplied. locked: supplied, Set not earned. available: earned, not yet used. redeemed: used. */
export type RewardState = 'to_be_announced' | 'locked' | 'available' | 'redeemed'
export interface Redemption { setId: string; edition: EditionKey }

export interface PublicReward { state: RewardState; name?: string; art?: string; description?: string }

export function rewardFor(setId: string, edition: EditionKey, rewards: Reward[] = REWARDS): Reward | undefined {
  return rewards.find(r => r.setId === setId && r.edition === edition)
}

export function publicReward(setId: string, edition: EditionKey, earned: boolean, redemptions: Redemption[] = [], rewards: Reward[] = REWARDS): PublicReward {
  const reward = rewardFor(setId, edition, rewards)
  if (!reward) return { state: 'to_be_announced' }
  const used = redemptions.some(r => r.setId === setId && r.edition === edition)
  return { state: used ? 'redeemed' : earned ? 'available' : 'locked', name: reward.name, art: reward.art, description: reward.description }
}

/**
 * The server-side gate a future redemption action must pass: true only for the supplied reward of a Set this customer has earned and not yet used.
 * `progress` must come from the server's own reading of the customer's finished artwork; nothing from the browser belongs in it.
 * How often a reward may be used is not decided: until it is, one use is assumed and no action calls this.
 */
export function mayRedeem(effectId: string, progress: EditionProgress[], redemptions: Redemption[] = [], rewards: Reward[] = REWARDS): boolean {
  const reward = rewards.find(r => r.effectId === effectId)
  if (!reward) return false
  const earned = progress.some(p => p.setId === reward.setId && p.edition === reward.edition && p.earned)
  return earned && !redemptions.some(r => r.setId === reward.setId && r.edition === reward.edition)
}

/** Mistakes in a supplied list, in words. Empty means usable. */
export function rewardProblems(rewards: Reward[], offeredEffectIds: Set<string>): string[] {
  const out: string[] = []
  const slots = new Set<string>(), ids = new Set<string>()
  for (const r of rewards) {
    const slot = `${r.setId}/${r.edition}`
    if (!SETS.some(s => s.id === r.setId && s.editions.some(e => e.edition === r.edition))) out.push(`${slot}: no such Set edition`)
    if (slots.has(slot)) out.push(`${slot}: more than one reward`)
    if (ids.has(r.effectId)) out.push(`${r.effectId}: used twice`)
    if (offeredEffectIds.has(r.effectId)) out.push(`${r.effectId}: already offered in the Studio, so not exclusive`)
    if (!r.name.trim() || !r.art.trim() || !r.description.trim()) out.push(`${slot}: name, artwork and description are all required`)
    slots.add(slot); ids.add(r.effectId)
  }
  return out
}
