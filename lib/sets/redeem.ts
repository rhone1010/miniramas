// lib/sets/redeem.ts
// Server-side only. One complimentary creation per earned achievement: verified here, reserved atomically when the request is accepted (database function reserve_set_reward,
// migration 074), consumed only when the artwork finishes, released if it permanently fails. No checkout, coupon, credit or payment is involved.
import { setsProgress } from './store'
import { creationSeries, mayRedeem, rewardFor } from './rewards'
import { REWARD_ASPECTS } from './reward-render'
import { SETS, type EditionKey } from './catalog'

type Db = { from: (table: string) => any; rpc: (fn: string, args: Record<string, unknown>) => any }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const GROUPS_ASPECTS = new Set(['9:16', '2:3', '1:1', '4:3', '3:2', '16:9'])

export class RedeemError extends Error {
  constructor(public code: string, public status: number) { super(code) }
}

export interface RedeemRequest { userId: string; setId: string; edition: string; series?: string | null; sourceImageRef: string; aspect: string; subject?: string | null; requestId: string }

export async function createRewardCreation(db: Db, req: RedeemRequest): Promise<{ portfolioId: string }> {
  const set = SETS.find(s => s.id === req.setId)
  const edition = set?.editions.find(e => e.edition === req.edition)
  if (!set || !edition || !rewardFor(set.id)) throw new RedeemError('unknown_achievement', 400)
  const series = creationSeries(edition.edition as EditionKey, req.series)
  if (!series) throw new RedeemError('series_required', 400)
  if (!UUID.test(req.requestId)) throw new RedeemError('invalid_request_id', 400)
  if (!req.sourceImageRef) throw new RedeemError('source_image_required', 400)
  const aspect = (REWARD_ASPECTS as readonly string[]).includes(req.aspect) ? req.aspect : ''
  if (!aspect || (series === 'groups' && !GROUPS_ASPECTS.has(aspect))) throw new RedeemError('shape_not_allowed', 400)

  /* The server's own reading of the customer's artwork and ledger decides; nothing the browser says about progress is used. */
  const progress = await setsProgress(db, req.userId)
  if (!progress.persisted || !progress.rewardsEnabled) throw new RedeemError('rewards_unavailable', 503)
  const held = progress.redemptions.find(r => r.setId === set.id && r.edition === edition.edition)
  if (held?.portfolioId && held.portfolioId.toLowerCase() === req.requestId.toLowerCase()) return { portfolioId: held.portfolioId }   // the same request, repeated
  if (held) throw new RedeemError(held.status === 'redeemed' ? 'already_redeemed' : 'already_in_progress', 409)
  if (!mayRedeem(set.id, edition.edition as EditionKey, progress.editions, progress.redemptions)) throw new RedeemError('not_earned', 403)

  const reward = rewardFor(set.id)!
  const { data, error } = await db.rpc('reserve_set_reward', {
    p_id: req.requestId, p_user: req.userId, p_set: set.id, p_edition: edition.edition, p_series: series,
    p_effect: reward.effectId, p_source: req.sourceImageRef, p_aspect: aspect, p_subject: req.subject ?? null,
  })
  if (error) {
    const msg = String(error.message || '')
    if (/reward_already_/.test(msg)) throw new RedeemError(/redeemed/.test(msg) ? 'already_redeemed' : 'already_in_progress', 409)
    console.error('[sets/redeem] reserve failed', msg)
    throw new RedeemError('reward_unavailable', 503)
  }
  if (typeof data !== 'string') throw new RedeemError('reward_unavailable', 503)
  return { portfolioId: data }
}

/** Called when a reward creation finishes: the entitlement is consumed. Idempotent. */
export async function consumeReward(db: Db, portfolioId: string): Promise<void> {
  const r = await db.from('set_reward_redemptions').update({ status: 'redeemed', redeemed_at: new Date().toISOString() }).eq('portfolio_id', portfolioId).eq('status', 'reserved')
  if (r.error) console.error('[sets/redeem] consume failed', r.error.message)
}

/** Called when a reward creation permanently fails: the reservation is released and the reward can be used again. */
export async function releaseReward(db: Db, portfolioId: string): Promise<void> {
  const r = await db.from('set_reward_redemptions').delete().eq('portfolio_id', portfolioId).eq('status', 'reserved')
  if (r.error) console.error('[sets/redeem] release failed', r.error.message)
}
