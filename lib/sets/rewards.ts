// lib/sets/rewards.ts
// The ten exclusive rewards (owner-approved 2026-12-07): one per Set, complimentary. Each earned achievement grants ONE creation, and the achievement stays earned afterwards.
// This list reaches the browser, so it has no prompt: prompts live in reward-prompts.ts (server only).
import { SETS, type EditionKey, type SetSeries } from './catalog'
import type { EditionProgress } from './progress'

export interface Reward {
  /** The exclusive effect's id. Not an effect offered in the Studio: reachable only through its Set. */
  effectId: string
  setId: string
  name: string
  /** 2:3 showcase artwork, shown in every state, unobscured. */
  art: string
  description: string
}

export const REWARDS: Reward[] = [
  { setId: 'mineralogist', effectId: 'precious_opal', name: 'Precious Opal', art: '/sets/rewards/precious_opal.webp', description: 'Your subject carved from Australian opal, with emerald, blue, violet and fire flashing inside the stone.' },
  { setId: 'glassmaker', effectId: 'murano_glass', name: 'Murano Glass', art: '/sets/rewards/murano_glass.webp', description: 'A hand-sculpted Venetian glass masterpiece in sapphire, turquoise, amber and ruby, with ribbons of gold and millefiori.' },
  { setId: 'paper-alchemist', effectId: 'gilded_papercraft', name: 'Gilded Papercraft', art: '/sets/rewards/gilded_papercraft.webp', description: 'A sculpture of folded, cut and layered fine paper, picked out in genuine gold leaf.' },
  { setId: 'metallurgist', effectId: 'damascus_steel', name: 'Damascus Steel', art: '/sets/rewards/damascus_steel.webp', description: 'Forged from pattern-welded Damascus steel, its flowing layers following every contour of the likeness.' },
  { setId: 'naturalist', effectId: 'living_sculpture', name: 'Living Sculpture', art: '/sets/rewards/living_sculpture.webp', description: 'A smooth biomorphic sculpture whose hair or fur unfurls into leaves, petals and sea-shell curves.' },
  { setId: 'illuminator', effectId: 'aurora', name: 'Aurora', art: '/sets/rewards/aurora.webp', description: 'Woven ribbons of aurora light that describe your subject in emerald, sapphire, violet and rose.' },
  { setId: 'timekeeper', effectId: 'timeless_royalty', name: 'Timeless Royalty', art: '/sets/rewards/timeless_royalty.webp', description: 'An ancestral royal oil portrait, painted as if centuries ago and kept in a castle gallery.' },
  { setId: 'inventor', effectId: 'the_automaton', name: 'The Automaton', art: '/sets/rewards/the_automaton.webp', description: 'A handcrafted mechanical masterpiece of brass, bronze and steel, with its gears and springs on show.' },
  { setId: 'master-curator', effectId: 'the_masterpiece', name: 'The Masterpiece', art: '/sets/rewards/the_masterpiece.webp', description: 'A gallery oil painting in confident, visible brushwork and palette-knife impasto.' },
  { setId: 'triple-crown', effectId: 'imperial_porcelain', name: 'Imperial Porcelain', art: '/sets/rewards/imperial_porcelain.webp', description: 'Luminous white porcelain with hand-painted cobalt ornament and raised 24-karat gold.' },
]

export const REWARD_EFFECT_IDS = new Set(REWARDS.map(r => r.effectId))

/** locked: not earned. available: earned, not used. crafting: the creation is under way. redeemed: used. */
export type RewardState = 'locked' | 'available' | 'crafting' | 'redeemed'
export interface Redemption { setId: string; edition: EditionKey; status: 'reserved' | 'redeemed'; portfolioId?: string | null }

export interface PublicReward { state: RewardState; effectId: string; name: string; art: string; description: string; portfolioId?: string | null }

export function rewardFor(setId: string, rewards: Reward[] = REWARDS): Reward | undefined {
  return rewards.find(r => r.setId === setId)
}
export const rewardByEffect = (effectId: string, rewards: Reward[] = REWARDS) => rewards.find(r => r.effectId === effectId)

export function publicReward(setId: string, edition: EditionKey, earned: boolean, redemptions: Redemption[] = [], rewards: Reward[] = REWARDS): PublicReward {
  const reward = rewardFor(setId, rewards)!
  const used = redemptions.find(r => r.setId === setId && r.edition === edition)
  const state: RewardState = used ? (used.status === 'redeemed' ? 'redeemed' : 'crafting') : earned ? 'available' : 'locked'
  return { state, effectId: reward.effectId, name: reward.name, art: reward.art, description: reward.description, ...(used?.portfolioId ? { portfolioId: used.portfolioId } : {}) }
}

/** The Series a creation may be made in: an edition's own Series, or (Triple Crown) the customer's choice of the three. */
export function creationSeries(edition: EditionKey, chosen?: string | null): SetSeries | null {
  if (edition !== 'cross') return edition
  return chosen === 'portraits' || chosen === 'pets' || chosen === 'groups' ? chosen : null
}

/**
 * The server-side gate redemption must pass: true only for the reward of an achievement this customer has earned and not yet used (or reserved).
 * `progress` must come from the server's own reading of the customer's artwork; nothing from the browser belongs in it.
 */
export function mayRedeem(setId: string, edition: EditionKey, progress: EditionProgress[], redemptions: Redemption[] = [], rewards: Reward[] = REWARDS): boolean {
  if (!rewardFor(setId, rewards)) return false
  const earned = progress.some(p => p.setId === setId && p.edition === edition && p.earned)
  return earned && !redemptions.some(r => r.setId === setId && r.edition === edition)
}

/** Mistakes in the list, in words. Empty means usable. */
export function rewardProblems(rewards: Reward[], offeredEffectIds: Set<string>): string[] {
  const out: string[] = []
  const sets = new Set<string>(), ids = new Set<string>()
  for (const r of rewards) {
    if (!SETS.some(s => s.id === r.setId)) out.push(`${r.setId}: no such Set`)
    if (sets.has(r.setId)) out.push(`${r.setId}: more than one reward`)
    if (ids.has(r.effectId)) out.push(`${r.effectId}: used twice`)
    if (offeredEffectIds.has(r.effectId)) out.push(`${r.effectId}: already offered in the Studio, so not exclusive`)
    if (!r.name.trim() || !r.art.trim() || !r.description.trim()) out.push(`${r.setId}: name, artwork and description are all required`)
    sets.add(r.setId); ids.add(r.effectId)
  }
  for (const s of SETS) if (!sets.has(s.id)) out.push(`${s.id}: no reward`)
  return out
}
