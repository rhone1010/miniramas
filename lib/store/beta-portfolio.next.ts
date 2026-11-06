import { freeBetaMode } from '@/lib/free-beta.next'
import { supabaseAdmin } from '@/lib/supabase'
import { normalizeAspectChoice, type CreatePortfolioCheckoutArgs } from './portfolio-checkout'
import { isGroupsFormat, GROUPS_EFFECTS } from '@/lib/v1/groups/groups-effects'
import { PETS_35 } from '@/lib/v1/pets/pets-catalog-35'
import { PRESET_LABELS } from '@/lib/v1/portraits/portraits-shared'

export function assertBetaPortfolioActive(origin: unknown): void {
  if (origin === 'beta' && !freeBetaMode()) throw new Error('beta_studio_closed')
}

/** Same portfolio/item records and renderer; no purchase, credit or entitlement. */
export async function createBetaPortfolio(args: CreatePortfolioCheckoutArgs, requestId: string) {
  if (!freeBetaMode()) throw new Error('beta_studio_closed')
  if (!args.userId) throw new Error('portfolio_purchase_requires_user')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new Error('portfolio_invalid_request_id')
  const registry = args.series === 'portraits' ? PRESET_LABELS : args.series === 'pets' ? PETS_35 : args.series === 'groups' ? GROUPS_EFFECTS : null
  if (!registry) throw new Error('portfolio_invalid_series')
  const ids = args.selectedEffectIds
  if (![1, 4, 8, 16].includes(ids.length) || new Set(ids).size !== ids.length) throw new Error('portfolio_invalid_size')
  if (ids.some(id => typeof id !== 'string' || !Object.hasOwn(registry, id))) throw new Error('portfolio_invalid_effect')
  if (!args.sourceImageRef) throw new Error('portfolio_source_image_required')
  if (args.series === 'groups' && !isGroupsFormat(args.aspectRatio)) throw new Error('format_not_allowed')
  const { data, error } = await supabaseAdmin.rpc('beta_create_studio_portfolio', {
    p_id: requestId, p_user: args.userId, p_series: args.series, p_effects: ids,
    p_source: args.sourceImageRef, p_pose: args.pose ?? null,
    p_aspect: args.series === 'groups' ? args.aspectRatio : normalizeAspectChoice(args.aspectRatio),
    p_subject: args.subject ?? null, p_skip_redirect: args.skipRedirect === true,
  })
  if (error || typeof data !== 'string' || data.toLowerCase() !== requestId.toLowerCase()) throw new Error('beta_portfolio_unavailable')
  return { beta: true, portfolioId: data as string }
}
