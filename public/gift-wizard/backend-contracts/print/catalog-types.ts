// lib/v1/print/catalog-types.ts
//
// The stable, dependency-free contract for the canonical product catalog, shared by the Print Shop and the Gift Wizard.
// Types only: Codex can copy this file verbatim. Bump CATALOG_CONTRACT_VERSION on any breaking change to a shape here.
//
// Everything is SERVER-OWNED. Pixel sizes are what Prodigi's sandbox returned for the SKU, not computed. No wholesale
// cost, margin or supplier data appears in any shape: this is customer-facing.

export const CATALOG_CONTRACT_VERSION = 1

export type ProductKind = 'flat_print' | 'canvas' | 'framed_print' | 'matted_frame' | 'framed_canvas' | 'mug' | 'greeting_card'
export type ProductFamily = 'fine_art' | 'premium' | 'canvas' | 'framed' | 'matted' | 'framed_canvas' | 'mug' | 'card'

/** The shape of the lab file as Prodigi defines it for the SKU. */
export type Orientation = 'square' | 'portrait' | 'landscape' | 'wrap' | 'spread'

export interface Px { w: number; h: number }
export interface Sides { left: number; right: number; top: number; bottom: number }

/** Why a product cannot be bought yet. A product with status 'launch' has no reason. */
export type DisabledReason =
  | 'not_launched'                    // a verified family that is not part of the launch catalog
  | 'retail_price_pending'            // verified SKU, no approved retail price
  | 'composition_behavior_pending'    // launch candidate whose artwork placement is not approved
  | 'not_a_launch_candidate'          // verified SKU that is not planned for sale
  | 'mockup_template_pending'         // built and priced, but no approved product mockup template exists yet
  | 'orientation_unverified'          // one product whose Prodigi print-area orientation contradicts its listed size

export type ProductStatus = 'launch' | 'disabled'

export interface PrintRequirements {
  /** Pixels per inch the finished file is built for (the upscale target). */
  ppi: number
  /** The whole file the lab receives, in the orientation the SKU defines. */
  finalPx: Px
  /** The picture area inside the file. Equals finalPx except canvas wrap. (Mounted frames: Prodigi's area IS the picture.) */
  picturePx: Px
  /** Mirrored or extended margin around the picture (canvas). Zero for flat prints. */
  wrapPx: Sides
  /** Width / height of the picture area: the shape an artwork must be composed to. */
  pictureAspect: number
  skuOrientation: Orientation
  /**
   * The file for LANDSCAPE artwork on a portrait-defined SKU (width and height swapped, as geometry.ts does). Whether
   * Prodigi accepts the rotated file is NOT yet verified by a sandbox order. null for squares, mugs and cards.
   */
  rotatedFile: { finalPx: Px; verifiedWithProdigi: false } | null
  /** Prodigi publishes no safe-area specification for these products; null means "not available", never "zero". */
  safeArea: null
}

export interface ProductionSpec {
  profile: 'flat_print' | 'mug_wrap' | 'card_spread'
  /** Facts from Prodigi's API or its own templates. */
  verified: Record<string, unknown>
  /** LITEN composition decisions: not Prodigi specifications. */
  policy: Record<string, unknown>
  /** What Prodigi does not publish. Never turned into a number. */
  unverified: string[]
}

export interface PricePoint {
  /** The approved regular unit price, USD cents. */
  regularCents: number
  /** What is charged per unit right now: the holiday price while the promotion applies, otherwise the regular price. */
  priceCents: number
  /** regularCents - priceCents; 0 when no discount applies. */
  savingsCents: number
  /** Whole-number percentage off the regular price (rounded down so a headline never overstates); 0 when no discount applies. */
  savingsPercent: number
  /** Set only while an ACTUAL discount applies. A promotion price that equals the regular price shows no promotion. */
  promotion: { id: string; label: string; headline: string } | null
  /** The card's same-artwork add-on terms; present on the card SKU only. Applied at checkout, never here. */
  addOn: { priceCents: number; savingsCents: number; savingsPercent: number; requires: 'same_artwork_companion' } | null
}

export interface CanonicalProduct {
  /** Stable id, e.g. 'fine_art:12x18'. Never a Prodigi SKU; the wizard and orders use this. */
  productId: string
  kind: ProductKind
  family: ProductFamily
  familyLabel: string
  size: string                       // '12x18', '11oz', '7x5'
  label: string
  note: string
  sku: string
  /** Fixed attributes sent to quotes and orders (e.g. { wrap: 'MirrorWrap' }). Not customer-selectable. */
  attributes: Record<string, string>
  /** Options Prodigi offers that we deliberately do not expose. Informational only. */
  unexposedOptions: Record<string, string[]>
  /** The unit price CHARGED right now, USD cents, or null when none is approved: the holiday price while a promotion applies, otherwise the regular price. Same number the cart, Stripe and the order use. Shipping is never part of this: use a Prodigi quote. */
  retailCents: number | null
  /** Regular price, holiday price, savings and the promotion, from lib/v1/print/pricing.ts. null when no price is approved. Show a regular price only when `pricing.promotion` is set. */
  pricing: PricePoint | null
  status: ProductStatus
  disabledReason: DisabledReason | null
  /** How the lab file is produced: flat prints (incl. matted frame and framed canvas), the mug wrap, the card spread. null for products with no profile. */
  artworkProfile: 'flat_print' | 'mug_wrap' | 'card_spread' | null
  /** The production specification: what Prodigi verified, what LITEN decided, what is still unverified. null for the launch families (their geometry is the whole story). */
  production?: ProductionSpec | null
  requirements: PrintRequirements
}

/** How a given artwork relates to a product's picture area. Nothing here removes content. */
export type ArtworkFit =
  | 'exact'          // same aspect: resample only
  | 'resample'       // within 2%: a tiny resample, no new content
  | 'extend'         // up to 20%: background extension (outpaint, or mirror for canvas wrap)
  | 'unavailable'    // beyond what the current rules allow. Larger controlled extensions need approved composition behavior.

export interface ProductFit { fit: ArtworkFit; extensionFraction: number }

export interface CatalogProduct extends CanonicalProduct {
  /** Present only when the request supplied artwork dimensions. */
  artworkFit?: ProductFit
  /** True when the product can be added to a cart: status launch AND (when artwork was supplied) its fit is not 'unavailable'. */
  selectable: boolean
}

export interface CatalogResponse {
  contractVersion: typeof CATALOG_CONTRACT_VERSION
  /** Changes whenever any product, price, status or geometry changes. Carry it on checkout lines; reject stale values. */
  catalogVersion: string
  /** Rules used to compute artworkFit, so a UI can explain unavailable products. */
  fitRules: { resampleMaxFraction: number; extendMaxFraction: number }
  artwork: { width: number; height: number } | null
  products: CatalogProduct[]
}
