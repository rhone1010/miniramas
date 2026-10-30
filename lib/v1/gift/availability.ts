// lib/v1/gift/availability.ts
//
// PRODUCT AVAILABILITY FOR THE SHARED PRODUCT STUDIO. Answers, per product and for THIS session's selected artwork, the three questions the contract keeps apart (presentation.ts):
//   purchasable   can it be bought at all: a verified Prodigi product, launched, with an approved price (catalog status). Independent of the artwork's shape and of any photograph.
//   adaptation    what must be done to the selected artwork to make this product's shape: nothing, a bounded extension, or an NB2.1 adaptation. The original artwork is never modified.
//   preview       how the customer will SEE it before approving: an approved scene (a photograph of the product with the artwork in it) or the artwork exactly as printed in the product's shape.
// Any selected artwork can be adapted to any purchasable product (composition-plan.ts has a plan for every launch product for every series), so shape never makes a product unavailable.
// Orientation support is reported as data: square and portrait are verified; landscape is not (Prodigi publishes no landscape SKU, and turning a portrait SKU's file is unverified).

import { allProducts, type CanonicalProduct } from '../print/catalog'
import type { PricePoint } from '../print/catalog-types'
import { ratioOf } from './aspects'
import type { Series } from './types'
import { planContextFor, planFor } from './composition-plan'
import { GIFT_ENABLED_FAMILIES, GIFT_PRODUCT_HOLDS } from '../print/gift-enablement'
import { resolveBeautyScene } from './beauty-scenes'
import { FRAME_COLOR_DEFAULT, frameColorsFor, lineFrameColor } from './frame-colors'
import { MUG_PANORAMA_CENTERED, MUG_PANORAMA_SHAPE, MUG_SINGLE_PANEL_V2, mugPanoramaPlacement, type MugPanoramaPlacement, type MugSinglePanelPlacement } from '../print/production-profiles'
import { generationAspectOf, generationShapeOf, generationTargetFor } from './generations'
import { GiftError, owned, type GiftDeps } from './service'
import { approvedSceneFor, noScenePresentation, representationFields, type PreviewBasis } from './presentation'
import { realSceneRenderer } from './mockup-real'
import { scenesEnabledNow } from './mockup'
import { GIFT_CONTRACT_VERSION } from './types'

export interface ProductAvailability {
  productId: string
  sku: string
  family: string
  familyLabel: string
  size: string
  label: string
  orientation: string
  /** The unit price charged now (holiday or regular). */
  retailCents: number | null
  /** Regular price, holiday price, savings and the promotion (print/pricing.ts). Show the regular price only when pricing.promotion is set. */
  pricing: PricePoint | null
  /** The only thing that decides whether the customer may add it to a cart and pay. */
  purchasable: boolean
  disabledReason: string | null
  adaptation: {
    /** false only when the artwork already has the product's shape (exact, or within 2% by a free mirror extension). */
    required: boolean
    method: 'none' | 'deterministic' | 'generated'
    fit: 'exact' | 'resample' | 'extend'
    extensionFraction: number
    /** For 'generated': the NB2.1 ratio requested, then bounded extension finishes the exact shape. */
    generationAspect: string | null
    /** Paid calls the composition will make after purchase (estimates: nothing is generated before payment). */
    paidCalls: { nb21: number; outpaint: number }
    originalPreserved: true
  } | null
  preview: {
    representation: 'scene' | 'artwork_only'
    sceneId: string | null
    previewBasis: PreviewBasis
    physicalProductShown: boolean
    disclosureCode: 'artwork_only_preview' | null
    disclosure: string | null
  }
  /** Approval needs no photograph: the exact product-shaped artwork is a sufficient, honest basis. */
  approval: { possible: boolean; basis: PreviewBasis }
  /**
   * EVERY open condition that keeps this product from being sold, in the order they would be cleared (empty when purchasable). Codes: 'retail_price_pending' (no approved retail price),
   * 'family_not_launched' (the owner has not launched the family), 'orientation_unverified' (a Prodigi fact is still open for this size), 'not_a_launch_candidate'. Photography is never a blocker.
   */
  blockers: string[]
  /** The product-first generation for THIS product and the series of this session: the ratio asked of NB2.1, how much of the picture is trimmed to reach the exact shape (fraction per axis), or why it cannot. */
  generation: ({ supported: true; requestedAspect: string; trimFraction: number; geometryKey: string } | { supported: false; reason: 'no_ratio_within_bound_for_series' | 'not_a_launch_candidate' }) & {
    /** Mug only: the two picture compositions the customer can choose (send `composition` to POST .../generations), each with what the series can make. null for every other product. The top-level fields describe the first supported one (square, landscape). */
    options?: Array<{ composition: 'panorama' | 'square' | 'landscape'; picturePx: { w: number; h: number }; /** Where this picture sits in the print file and in the preview view: for 'panorama' the whole file (rolled so the subjects face out), for a panel ONE panel, front face, reverse white. */ placement: MugSinglePanelPlacement | MugPanoramaPlacement; supported: boolean; requestedAspect?: string; trimFraction?: number; geometryKey?: string; reason?: string }> | null
  }
  /** Frame colour (Classic Frame, Matted Frame, Framed Canvas; null for every other product): the exact Prodigi values this product is sold in, the default, and the colour currently selected for this session's line of the product (the default when none). */
  frameColors: { supported: string[]; default: string; selected: string } | null
  /** Which display-only beauty photograph may show this configuration (finish, orientation and opening all match), the artwork input it needs, or why none (lib/v1/gift/beauty-scenes.ts). */
  beauty: import('./beauty-scenes').BeautyRouting
  /** The manufacturing configuration the backend sends to Prodigi. Fixed by LITEN, not customer-selectable; `unexposed` lists what Prodigi offers that is deliberately not offered. */
  configuration: { artworkProfile: 'flat_print' | 'mug_wrap' | 'card_spread' | null; skuOrientation: string; fixedAttributes: Record<string, string>; unexposed: Record<string, string[]>; picturePx: { w: number; h: number }; finalPx: { w: number; h: number }; pictureAspect: number
    /** The shape of the picture a GENERATION for this product has (equals picturePx except the mug: the full-wrap band 2670 x 1034, with the 1/8 inch unprinted rim and base inside the 2670 x 1110 lab file). */
    generationPicturePx: { w: number; h: number }; generationAspect: number; layout: 'flat' | 'mug_single_panel_v2' | 'mug_panorama_21x9' | 'card_spread' }
}

export interface AvailabilityView {
  contractVersion: typeof GIFT_CONTRACT_VERSION
  sessionId: string
  favoriteId: string | null
  /** The shape the selected artwork was made in. */
  masterAspect: string
  products: ProductAvailability[]
  /** Per orientation: whether any purchasable product has it, and which (a product is offered in an orientation only if it is in `productIds`). */
  orientations: Record<'square' | 'portrait' | 'landscape', { supported: boolean; reason: string | null; productIds: string[] }>
}

/** Every open condition, not just the first (the catalog's disabledReason is the first). */
export function blockersOf(p: CanonicalProduct): string[] {
  if (p.status === 'launch') return []
  if (p.disabledReason === 'not_a_launch_candidate') return ['not_a_launch_candidate']
  const b: string[] = []
  if (GIFT_PRODUCT_HOLDS[p.productId]) b.push(GIFT_PRODUCT_HOLDS[p.productId])
  if (p.retailCents === null) b.push('retail_price_pending')
  if (!GIFT_ENABLED_FAMILIES.includes(p.family)) b.push('family_not_launched')
  return b.length ? b : [p.disabledReason ?? 'not_launched']
}
function genOne(t: NonNullable<ReturnType<typeof generationTargetFor>>) {
  const ext = Math.max(ratioOf(t.aspect) / t.targetAspect, t.targetAspect / ratioOf(t.aspect)) - 1
  return { requestedAspect: t.aspect, trimFraction: Math.round((1 - 1 / (1 + ext)) * 1e4) / 1e4, geometryKey: t.geometryKey }
}
function genOf(p: CanonicalProduct, series: Series | null, people: number | null): ProductAvailability['generation'] {
  if (p.disabledReason === 'not_a_launch_candidate') return { supported: false, reason: 'not_a_launch_candidate' }
  if (p.family === 'mug') {
    // The mug is generated directly as the 21:9 panorama (the whole 2670 x 1110 file); the single panels are not offered for a new generation.
    const t = generationTargetFor(p, series, people, 'panorama')
    const options = [t ? { composition: 'panorama' as const, picturePx: { ...MUG_PANORAMA_SHAPE }, placement: mugPanoramaPlacement(MUG_PANORAMA_CENTERED), supported: true, ...genOne(t) } : { composition: 'panorama' as const, picturePx: { ...MUG_PANORAMA_SHAPE }, placement: mugPanoramaPlacement(MUG_PANORAMA_CENTERED), supported: false, reason: 'no_ratio_within_bound_for_series' }]
    return t ? { supported: true, requestedAspect: t.aspect, trimFraction: genOne(t).trimFraction, geometryKey: t.geometryKey, options } : { supported: false, reason: 'no_ratio_within_bound_for_series', options }
  }
  const t = generationTargetFor(p, series, people)
  if (!t) return { supported: false, reason: 'no_ratio_within_bound_for_series' }
  return { supported: true, ...genOne(t) }
}

export async function getProductAvailability(deps: GiftDeps, userId: string, sessionId: string): Promise<AvailabilityView> {
  const rec = await owned(deps, userId, sessionId)
  if (rec.refunded_at) throw new GiftError('order_refunded')
  if (!rec.series) throw new GiftError('session_not_found')
  const ctx = planContextFor(rec)
  const generationsFlow = rec.flow === 'generations' && !rec.collection_preview_id          // the product-first journey of a photo session: the mug is the 21:9 panorama
  const scenes = scenesEnabledNow() ? (deps.mockup?.scenes ?? realSceneRenderer) : null
  const legacy = noScenePresentation() === 'calibrated'
  const selectedColor = (p: CanonicalProduct) => { const line = rec.lines.find(l => l.productId === p.productId); return line ? lineFrameColor(p, line) : frameColorsFor(p) ? FRAME_COLOR_DEFAULT : null }
  const products: ProductAvailability[] = allProducts().map(p => {
    const purchasable = p.status === 'launch' && p.retailCents !== null
    const plan = purchasable ? planFor(p, ctx) : null
    const sceneId = purchasable && scenes ? approvedSceneFor(p, id => scenes.describe(id)) : null
    const rep = representationFields(sceneId ? 'scene' : legacy ? 'calibrated' : 'artwork')
    const nb21 = plan?.method === 'generated' ? 1 : 0
    const outpaint = plan ? (plan.method === 'deterministic' ? (plan.fit === 'extend' ? 1 : 0) : ((plan.generationExtensionFraction ?? 0) > 0.02 + 1e-10 ? 1 : 0)) : 0
    return {
      productId: p.productId, sku: p.sku, family: p.family, familyLabel: p.familyLabel, size: p.size, label: p.label, orientation: p.requirements.skuOrientation, retailCents: p.retailCents, pricing: p.pricing,
      purchasable: purchasable && !!plan, disabledReason: purchasable ? (plan ? null : rec.collection_preview_id && !rec.source_path ? 'source_photograph_not_kept' : 'no_bounded_adaptation') : (p.disabledReason ?? 'not_launched'),
      adaptation: plan ? { required: !(plan.method === 'deterministic' && (plan.fit === 'exact' || plan.fit === 'resample')), method: plan.method === 'deterministic' && plan.fit === 'exact' ? 'none' : plan.method, fit: plan.fit, extensionFraction: plan.extensionFraction, generationAspect: plan.generationAspect, paidCalls: { nb21, outpaint }, originalPreserved: true } : null,
      preview: { representation: rep.representation === 'scene' ? 'scene' : 'artwork_only', sceneId, previewBasis: rep.previewBasis, physicalProductShown: rep.physicalProductShown, disclosureCode: rep.disclosureCode, disclosure: rep.disclosure },
      approval: { possible: purchasable && !!plan, basis: rep.previewBasis },
      blockers: blockersOf(p),
      beauty: resolveBeautyScene(p, selectedColor(p)),
      frameColors: frameColorsFor(p) ? { supported: [...frameColorsFor(p)!], default: FRAME_COLOR_DEFAULT, selected: selectedColor(p)! } : null,
      generation: genOf(p, rec.series, rec.analysis.peopleCount ?? null),
      configuration: { artworkProfile: p.artworkProfile, skuOrientation: p.requirements.skuOrientation, fixedAttributes: p.attributes, unexposed: p.unexposedOptions, picturePx: p.requirements.picturePx, finalPx: p.requirements.finalPx, pictureAspect: p.requirements.pictureAspect, generationPicturePx: generationShapeOf(p, p.family === 'mug' && generationsFlow ? 'panorama' : undefined), generationAspect: generationAspectOf(p, p.family === 'mug' && generationsFlow ? 'panorama' : undefined), layout: p.family === 'mug' ? (generationsFlow ? MUG_PANORAMA_CENTERED : MUG_SINGLE_PANEL_V2) : p.family === 'card' ? 'card_spread' : 'flat' },
    }
  })
  const orient = (o: 'square' | 'portrait' | 'landscape') => { const ids = products.filter(x => x.purchasable && x.configuration.skuOrientation === o).map(x => x.productId); return { supported: ids.length > 0, reason: ids.length ? null : `no_${o}_sku_verified_with_prodigi`, productIds: ids } }
  return {
    contractVersion: GIFT_CONTRACT_VERSION, sessionId: rec.id, favoriteId: rec.artwork_preview_id, masterAspect: rec.master_aspect ?? '',
    products,
    orientations: {
      square: orient('square'), portrait: orient('portrait'),
      landscape: orient('landscape'),        // Prodigi has one landscape-defined wall SKU, the framed canvas 12 x 8; no other family has one (and turning a portrait SKU's file is unverified)
    },
  }
}
