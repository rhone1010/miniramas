import type {PricePoint} from '../print/catalog-types';
import type {PreviewRepresentation} from './types';
import {GIFT_CONTRACT_VERSION} from './types';
import type {MugSinglePanelPlacement,MugPanoramaPlacement} from '../print/production-profiles';
type PreviewBasis=PreviewRepresentation['previewBasis'];
export interface ProductAvailability {
  productId: string
  sku: string
  family: string
  familyLabel: string
  size: string
  label: string
  orientation: string
  retailCents: number | null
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
