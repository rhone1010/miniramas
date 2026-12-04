// lib/v1/gift/types.ts
//
// THE GIFT WIZARD API CONTRACT. Types only, dependency-free apart from the catalog contract: Codex can copy this file.
// Names follow Codex's contracts.next.ts where one exists (Series, sourceRef, lineId, effectIds, BatchRequest).
//
// EVERYTHING HERE IS SERVER-OWNED. The browser sends: a photo, product choices, optional effect picks and an idempotency
// key. It never sends proof of payment, a price, a batch count, a free-batch flag or a clean-image URL, and none of those
// is accepted if sent. Clean masters never appear in any shape below.
//
// Auth: every endpoint requires a signed-in account (401 { error: 'sign_in_required' }) and only ever sees that
// account's sessions (404 { error: 'session_not_found' } for anyone else's, indistinguishable from a missing one).

import type { Orientation } from '../print/catalog-types'

export const GIFT_CONTRACT_VERSION = 1

export type Series = 'portraits' | 'pets' | 'groups'
export type PreviewStatus = 'pending' | 'generating' | 'ready' | 'failed'
/** 'collection': the one-preview batch of a session started from My Collection (057): the owned artwork, already finished, nothing to generate. */
export type SubjectGender = 'female' | 'male' | 'unknown'
export type BatchKind = 'free' | 'paid' | 'collection' | 'generation'

/** What the source photo was identified as. Never a customer question. */
export interface SourceView {
  sourceRef: string                   // opaque id for this session's photo; not a path or URL
  width: number
  height: number
  series: Series
  /** Groups only: how many people were counted. */
  peopleCount: number | null
  /**
   * PORTRAITS ONLY: the apparent gender presentation of the one subject, from the same photo-analysis pass that checks age (no extra AI call).
   * 'female' | 'male' only when that pass reported one for a single subject. 'unknown' when it reported none, when more than one subject was seen
   * (mixed), when the check could not run, and for every session created before this field existed. null for pets and groups (not applicable).
   * Never guessed: on 'unknown' show the neutral/original Portraits previews and do not pick a gendered set silently.
   */
  subjectGender: SubjectGender | null
  /** The customer's own uploaded photo, as a signed URL that expires in an hour (re-read the session for a fresh one). Present so a restored session can show the photo; owner-checked like every route here. */
  photoUrl?: string | null
}

/** A product the customer chose BEFORE art exists. productId and size come from the canonical catalog (/api/v1/print/catalog). */
export interface GiftLine {
  lineId: string; productId: string; size: string; copies: number
  /** Generations flow: the accepted generation (picture) this line is made from. It is the line's approved composition, bound when the cart is set; it cannot change after payment. */
  generationId?: string
  /** Frame colour for Classic Frame, Matted Frame and Framed Canvas lines (Prodigi's own value; default 'black'); absent for every other product. Part of the composition identity: a different colour is a different approval. */
  frameColor?: string
}

/** The geometry a line will eventually print at, from the catalog. Informational: the server derives it. */
/**
 * The authoritative geometry a purchased line needs, from the canonical catalog, plus how the server will make it. Available as soon as
 * the products are chosen (before checkout), so the page can say what will happen and render the right mockup shape.
 */
export interface LineGeometry {
  lineId: string
  productId: string
  pictureAspect: number               // width / height of the picture area
  orientation: Orientation
  requiredPx: { w: number; h: number }   // the whole lab file, in the orientation Prodigi defines
  picturePx: { w: number; h: number }    // the picture inside it (canvas wrap excluded)
  wrapPx: { left: number; right: number; top: number; bottom: number }
  /** Lines with the same key share ONE composition (and its files); each keeps its own approval, correction and print job. */
  geometryKey: string
  sharedWithLineIds: string[]            // the OTHER lines with this key
  /** 'deterministic': the selected artwork is adapted (never cropped or distorted). 'generated': a separate NB2.1 generation of the same effect at generationAspect, then bounded extension. */
  method: 'deterministic' | 'generated'
  fit: 'exact' | 'resample' | 'extend'
  extensionFraction: number
  generationAspect: string | null        // NB2.1 ratio requested for 'generated', else null
  /** The Prodigi SKU this line sells (frozen once purchased). */
  sku: string | null
  /** 'catalog': not purchased yet, today's catalog. 'frozen': the snapshot taken at checkout. 'legacy_catalog': an order that predates snapshots, resolved from today's catalog ONLY because the SKU still matches. */
  geometrySource: 'catalog' | 'frozen' | 'legacy_catalog'
  /** The catalog version the snapshot was taken at; null when not purchased or legacy. */
  frozenCatalogVersion: string | null
  /** 'unvalidated' for Groups photo regeneration (see policy.ts). Treat it as unverified until it is cleared. */
  adaptationValidation: 'not_applicable' | 'provisional' | 'unvalidated'
}

/**
 * How an initial preview was generated, recorded with it (migration 058; absent before it). Truthful, never a block: a preview that did not reach the generator's likeness bar is still delivered,
 * marked 'below_bar'; one the generator could not score is 'unscored'. The customer's original (the file the model returned) is stored untouched.
 */
export interface GenerationRecord {
  v: 1
  series: Series
  effectId: string
  aspect: string
  /** NB2 attempts made for this preview (each may be followed by a scoring call). */
  attempts: number
  passed: boolean | null
  quality: 'passed' | 'below_bar' | 'unscored'
  reason: string | null
  /** Per-figure likeness scores of the kept attempt, when the generator scored them. */
  scores: number[] | null
  /** Whether anything was done to the picture after the model returned it. For initial previews this is always outpaint false. */
  postProcessing: { outpaint: boolean; skipped: string | null }
  durationMs: number
}
export interface PreviewQuality { status: GenerationRecord['quality']; attempts: number }
export interface PreviewView {
  previewId: string
  slot: number                        // 1..size within its batch
  effectId: string
  status: PreviewStatus
  /** Signed, short-lived URL of the BAKED-WATERMARK preview. Present only when status is 'ready'. */
  url: string | null
  width: number | null
  height: number | null
  retryable: boolean
  /** Present once the preview is ready and was generated after migration 058; null otherwise. 'below_bar' is information, not a failure: the preview is complete and usable. */
  quality: PreviewQuality | null                  // failed and attempts remain
}

/**
 * Where a batch's generation stands, from the database alone (so it is right after a refresh, navigation or a dead request):
 *   complete  every preview of the batch is ready (kept forever; never regenerated)
 *   running   a preview is being generated right now (a live lease): poll the session, do not start anything
 *   stalled   unfinished and nothing is running (the request that was generating them ended): POST .../batches/{n}/retry resumes ONLY the unfinished previews
 *   failed    unfinished and every unfinished preview has used its attempts: nothing more can be generated for it
 * Resuming is safe to repeat and safe to run twice at once: each preview is claimed atomically, a ready preview is never touched, no new batch is reserved and nothing is charged.
 */
export type BatchGeneration = 'complete' | 'running' | 'stalled' | 'failed'
export interface BatchView {
  batchIndex: number                  // 1-based within the session
  kind: BatchKind
  complete: boolean                   // every preview of the batch is ready
  /** How many previews this batch actually holds: exactly the effects the customer selected (1 to 6; 1 for a collection batch). Batches made before migration 060 are all 6. */
  size: number
  previews: PreviewView[]             // `size` of them, in slot order
  generation: BatchGeneration
  /** Live counts for a progress display (they always add up to previews.length): ready = finished and stored; generating = being made right now; pending = waiting to start; failed = failed (see retryable and generation). */
  progress: { ready: number; generating: number; pending: number; failed: number }
}

/**
 * What the customer's next batch would cost, decided by the server from verified records. `remaining` is the previews left in that source; `maxBatchSize` is the most effects the next
 * request may select (1 to 6, never more than the previews left across free and packs, nor than the effects not yet used). A request may use both sources; it is refused whole, spending
 * nothing, if the two together cannot cover it.
 */
export type NextBatch =
  | { kind: 'free'; remaining: number; maxBatchSize: number }
  | { kind: 'paid'; packAvailable: true; remaining: number; maxBatchSize: number }
  | { kind: 'payment_required'; amountCents: 299; currency: 'USD' }
  | { kind: 'blocked'; reason: 'order_payment_required' | 'order_not_awaiting_artwork' | 'order_refunded' | 'refund_pending' | 'previous_batch_incomplete' | 'no_effects_remaining' | 'session_expired' | 'collection_session' | 'generations_flow' }

/**
 * PRODUCT-FIRST GENERATIONS (migration 059). One effect is chosen per session, then the customer generates a personalized composition FOR A PRODUCT at that product's exact aspect
 * (1:1, 2:3, ...), looks at it large, and accepts it or tries again. A composition is a whole picture: nothing is extended, mirrored or reframed after the customer accepts it.
 */
export interface GenerationView {
  /** Effect identity for selecting reusable artwork; older responses may omit it. */
  effectId?: string
  generationId: string
  status: 'pending' | 'generating' | 'ready' | 'failed'
  /** The product the generation was made for, and the picture shape it satisfies (every product with the same geometryKey can use it). */
  productId: string
  geometryKey: string
  /** Pixel size of the delivered picture: EXACTLY the product's aspect. Null until ready. */
  width: number | null
  height: number | null
  /** Watermarked large preview (signed URL, one hour); null until ready. Re-read the session or this generation for a fresh one. */
  url: string | null
  /** 'free' counts against the six free generations; 'paid' used a unit of a $2.99 pack. A failed generation counts for nothing. */
  kind: 'free' | 'paid' | 'correction'
  accepted: boolean
  acceptedAt: string | null
  /** The identity the order will pin (sha256 of the stored clean picture). Present when ready. */
  sha256: string | null
  quality: { status: 'passed' | 'below_bar' | 'unscored'; attempts: number } | null
  /** How the picture reached the exact aspect: 'native' = the model returned it; 'trim' = a sliver (the stated fraction per axis, never more than 10%; launch shapes need 0 to 1%) was trimmed from the edges. Never an extension. */
  conform: { method: 'native' | 'trim'; trimFraction: number } | null
  /** Failed and may be tried again with the same idempotency key (it costs nothing until it is delivered). */
  retryable: boolean
  createdAt: string
  /**
   * The small WATERMARKED comparison picture of this version (signed, one hour; about 640 px on the long edge) for showing the versions side by side; null until ready (and for a generation made before it existed:
   * use `url`). `url` is the large watermarked view. The clean production picture is never returned by any field.
   */
  selectionUrl: string | null
  /** 1-based position among the versions of this picture shape (retained for compatibility; not an allowance). null for a failed generation and for a post-purchase correction. */
  version: number | null
  /** The cart lines currently built on this version (empty = it is not the customer's pick). Choosing another version for a line replaces it and drops the line's approval. */
  selectedLineIds: string[]
}
export interface GenerationsView {
  /** The ONE effect chosen for this session (null until chosen) and the anchor preview that stands for it. */
  effectId: string | null
  anchorPreviewId: string | null
  items: GenerationView[]
  allowance: {
    freeTotal: number; freeUsed: number; freeRemaining: number
    freeAvailable: boolean; freeBlockedReason: 'session_limit' | 'photo_limit' | 'daily_limit' | 'lifetime_limit' | null
    /** Generations left in purchased packs. */
    paidUnits: number
    /** What the NEXT generation will be: 'free', 'paid' (from a pack), 'payment_required' (buy a pack: amountCents), or 'blocked' (see blockedReason). */
    next: 'free' | 'paid' | 'payment_required' | 'blocked'
    blockedReason: 'effect_not_chosen' | 'generation_in_progress' | 'session_expired' | 'order_refunded' | 'refund_pending' | 'order_not_awaiting_artwork' | null
    packPriceCents: 299; generationsPerPack: number; currency: 'USD'
  }
  inFlight: number
  maxInFlight: number
  /**
   * VARIATIONS (Gift Shop photo sessions). One entry per effect, product/size and picture shape (geometryKey): how many versions exist (not failed), the most there may be, and what is left. `enabled` is false for a Collection
   * (owned artwork) session: it has no variations. A request for another version (POST .../generations with mode 'new') answers 409 version_limit once `remaining` is 0; switching between versions that exist
   * (POST .../generations/{gid}/add-to-cart) never generates.
   */
  versions: { enabled: boolean; max: number; groups: Array<{ geometryKey: string; productId: string; effectId: string; used: number; remaining: number; generationIds: string[] }> }
}

export interface SessionView {
  contractVersion: typeof GIFT_CONTRACT_VERSION
  sessionId: string
  /** 'generations' = product-first journey (this block's `generations`); 'previews' = the six-preview journey (batches). A session never changes flow. Collection sessions are 'previews' but may still use `generations`. */
  flow: 'previews' | 'generations'
  /** Present for flow 'generations' and for collection sessions once 059 is applied; null otherwise. */
  generations: GenerationsView | null
  source: SourceView
  lines: GiftLine[]
  geometries: LineGeometry[]
  /** The aspect every preview master is generated at, decided by the server from the series (and people count). */
  masterAspect: string
  batches: BatchView[]
  usedEffectIds: string[]
  /**
   * PREVIEWS BEFORE PURCHASE. The first six and the second six previews are FREE with no product purchase (freeBatchesTotal is always 2, a server
   * constant); each further six is a verified $2.99 pack (paidPacksAvailable counts the account's unused packs). Free batches are server-controlled and
   * cannot be repeated by recreating a session: freeAvailable is false once this session's two are used (freeBlockedReason 'session_limit') or when an
   * account limit applies ('photo_limit' for the same photograph, 'daily_limit', 'lifetime_limit'); the customer can then buy a pack. A product purchase
   * grants no previews.
   */
  entitlement: { freeBatchesTotal: number; freeBatchesUsed: number; paidPacksAvailable: number; freeAvailable: boolean; freeBlockedReason: 'session_limit' | 'photo_limit' | 'daily_limit' | 'lifetime_limit' | null }
  /**
   * What is left, in PREVIEWS (migration 060). The entitlement above is the older, batch-shaped view of the same facts and stays for existing readers: freeBatchesUsed is the free previews used
   * divided by six, rounded up; freeAvailable is `allowance.free.remaining > 0`; paidPacksAvailable is the number of packs with anything left.
   */
  allowance: PreviewAllowance
  nextBatch: NextBatch
  expiresAt: string
  catalogVersion: string
  order: OrderView
  /** Where the session started: 'photo' (the customer uploaded a photo and generated previews) or 'collection' (an artwork the customer already owns, selected from My Collection; nothing to generate). */
  entrance: 'photo' | 'collection'
  /** For a 'collection' session: the owned artwork this session references (the owned piece itself is never modified). Null for photo sessions. */
  collection: { previewId: string; portfolioId: string | null } | null
  /** The one selected artwork (a preview id), or null. */
  artworkPreviewId: string | null
  /** One entry per purchased line, once the order is paid. */
  compositions: CompositionView[]
}

/** Where a paid order stands. 'not_submitted': payment is confirmed and the print partner does not have the order yet. */
export type ReceiptStage = 'not_submitted' | 'submitted' | 'in_production' | 'shipped' | 'delivered' | 'on_hold' | 'refund_requested' | 'refunded' | 'cancelled'
export interface OrderReceipt {
  orderNumber: string
  /** The print partner's own reference, once the order has been submitted. */
  fulfilmentReference: string | null
  paidAt: string; email: string | null; shippingAddress: Record<string, unknown> | null; shippingMethod: string | null
  items: Array<{ lineId: string; name: string; detail: string; effect: string; copies: number; retailCents: number; sku: string }>
  subtotalCents: number; shippingCents: number; taxCents: number; totalCents: number
  stage: ReceiptStage; stageText: string; deliveryText: string
  /** 'sent' only when the email service accepted the message. */
  confirmationEmail: 'sent' | 'sending' | 'not_sent'
}

/** 'needs_attention': the order is in a state the Gift flow does not expect (for example paid by another path before confirmation, so no batches were granted). Never shown as 'approved'; a person must look. */
export type OrderState = 'none' | 'checkout_open' | 'awaiting_artwork' | 'approved' | 'with_lab' | 'refund_requested' | 'refunded' | 'cancelled' | 'needs_attention'
export interface OrderView {
  receipt?: OrderReceipt | null
  orderId: string | null
  state: OrderState
  /** Always 2: the free previews are no longer granted by payment (see entitlement). Kept so existing readers keep working. */
  freeBatchesGranted: number
  /** The customer's FINAL approval time (set by POST .../finalize; also reflects orders approved before the split). Null until then. */
  approvedAt: string | null
  /** Same value as approvedAt, named for what it is. */
  finalApprovedAt: string | null
  /** When the order was released to manufacturing (an explicit operator step, never the customer's). Null until then. */
  releasedAt: string | null
  /** Whether anything has been handed to manufacturing. 'not_released' even after final approval. */
  manufacturing: 'not_released' | 'released' | 'with_lab'
  /** The My Collection piece created at approval (the one digital unlock), or null. */
  unlockPortfolioId: string | null
  totalCents: number | null
  disclosureVersion: string | null
}
/** Product-specific composition of the selected artwork for one purchased line. Nothing is manufactured until every line is approved. */
export interface CompositionView {
  lineId: string
  productId: string
  /** Same as LineGeometry.geometryKey/method/generationAspect/sharedWithLineIds, so one object per line is enough to render a mockup. */
  geometryKey: string | null
  method: 'deterministic' | 'generated' | null
  generationAspect: string | null
  sharedWithLineIds: string[]
  picturePx: { w: number; h: number } | null
  sku: string | null
  geometrySource: 'catalog' | 'frozen' | 'legacy_catalog'
  adaptationValidation: 'not_applicable' | 'provisional' | 'unvalidated'
  /** 'none': adapted from the selected artwork. 'favorite_reference': a new NB2.1 generation that was given the selected artwork as a reference.
   *  'photo_regeneration': a new generation from the customer's photograph (Groups). A new generation is NOT identical to the selected artwork: the customer approves what they see. */
  generationMode: 'none' | 'favorite_reference' | 'photo_regeneration' | null
  /** The artwork this composition is made from: the selected favorite. */
  sourceArtworkId: string | null
  status: 'none' | 'ready' | 'approved'
  compositionId: string | null
  attempt: number                      // 1, or 2 after the free correction
  correctionsRemaining: number         // 1 until the free correction is used; further changes go to Concierge
  previewUrl: string | null            // signed, watermarked, product-shaped
  width: number | null
  height: number | null
  fit: 'exact' | 'resample' | 'extend' | null
  /**
   * DURABLE PREPARATION STATE (migration 055), read from the database so it is right after a refresh, a navigation away or a dead request:
   *   not_started  nothing has been prepared or claimed for this gift yet: POST /compositions starts it
   *   preparing    a request holds the job right now (since preparingSince): poll the session, start nothing
   *   stalled      the request that was preparing it ended: POST /compositions resumes it (idempotent; never prepares anything twice at once)
   *   failed       the last attempt failed (failureCode); retryable says whether another attempt is allowed (3 in all), otherwise Concierge
   *   ready        the product-shaped artwork exists and awaits approval (status 'ready')
   *   approved     the customer approved it (status 'approved')
   * Before 055 is applied the server cannot see a job: states are ready/approved or not_started, exactly as before.
   */
  state: 'not_started' | 'preparing' | 'stalled' | 'failed' | 'ready' | 'approved'
  preparingSince: string | null
  failureCode: string | null
  attempts: number
  retryable: boolean
}

// ── requests and responses ─────────────────────────────────────────────

/** POST /api/v1/gift/sessions  { image_b64 }  -> 201 SessionView */
export interface CreateSessionRequest { image_b64: string }
export type CreateSessionError =
  | 'image_b64_required' | 'image_too_large' | 'image_not_base64' | 'image_unreadable'   // 400, source validation (shared with the Foyer)
  | 'sign_in_required'                                                                     // 401
  | 'age_restricted'                                                                       // 403, nothing is stored
  | 'unsupported_subject'                                                                  // 422, not a person, group or pet
  | 'analysis_unavailable'                                                                 // 503, retry

/** PUT /api/v1/gift/sessions/{id}/lines  { lines }  -> 200 SessionView. Replaces the selection. Launch products only. */
export interface SetLinesRequest { lines: Array<{ lineId: string; productId: string; copies: number }> }
export type SetLinesError = 'invalid_lines' | 'product_not_available' | 'product_not_available_for_artwork' | 'invalid_quantity' | 'duplicate_line' | 'catalog_unavailable'

/** POST /api/v1/gift/sessions/{id}/batches. Reserves the next batch (free or paid) and generates it. */
export interface BatchRequest {
  /** 8..80 characters, unique per intended batch. Repeating it returns the SAME batch and never charges or generates twice. */
  idempotencyKey: string
  /**
   * The 1 to 6 effects the customer selected, distinct, none already used in this session. The batch is EXACTLY these: the server adds nothing, so it generates (and spends allowance for) only
   * what was asked. None, more than six, a repeat or an effect the series cannot use answers 400 invalid_effect_selection; one already used, 400 effect_already_used.
   */
  effectIds: string[]
}
/** What the customer has left, in previews. `free` is this session's share of the free allowance (within the account limits); `paid` is the account's unused pack previews. */
export interface PreviewAllowance {
  free: { total: number; used: number; remaining: number; blockedReason: 'session_limit' | 'photo_limit' | 'daily_limit' | 'lifetime_limit' | null }
  paid: { remaining: number; packs: number }
  /** free.remaining + paid.remaining: the most previews that can still be requested. */
  remaining: number
  /** The most effects the next request may select now (0 when nothing can be requested: see nextBatch for why). */
  maxBatchSize: number
}
export type BatchResponse =
  /** `batchSize` is how many previews this request actually generated (= effectIds.length); `allowance` is what is left after it. */
  | { status: 'ok'; batch: BatchView; session: SessionView; batchSize: number; allowance: PreviewAllowance }
  | { status: 'partial'; batch: BatchView; session: SessionView; batchSize: number; allowance: PreviewAllowance; retryAfterSeconds: number }   // some previews failed or are still rendering: POST .../retry
export type BatchError =
  | 'invalid_idempotency_key' | 'invalid_effect_selection' | 'effect_already_used'                          // 400
  | 'session_not_found'                                                                                       // 404
  | 'payment_required'                                                                                        // 402 { error, amountCents: 299, currency: 'USD', requested, allowance }: the allowance cannot cover ALL of the request; nothing was spent
  | 'previous_batch_incomplete' | 'session_expired'                                                           // 409
  | 'generation_unavailable'                                                                                  // 503

/** GET /api/v1/gift/sessions/{id}/batches/{n} -> BatchView.   POST .../{n}/retry -> BatchResponse (only failed or unfinished previews run). */

/** POST /api/v1/gift/preview-pack/checkout { returnPath } -> embedded Stripe Checkout for ONE six-preview pack ($2.99).
 *  returnPath must be one of GIFT_RETURN_PATHS; the server builds the full return URL on its own origin. */
export const GIFT_RETURN_PATHS = ['/gift-wizard', '/gift-wizard.next.html'] as const
export interface PackCheckoutRequest { returnPath: typeof GIFT_RETURN_PATHS[number] }
export interface PackCheckoutResponse { clientSecret: string; stripeSessionId: string; amountCents: 299; publishableKey: string }
/** Payment is only ever recorded by the signed Stripe webhook (or POST /preview-pack/confirm re-verifying with Stripe). */
export interface PackConfirmRequest { stripeSessionId: string }
export interface PackConfirmResponse { confirmed: boolean; paidPacksAvailable: number }

/** DELETE /api/v1/gift/sessions/{id} -> 204. Removes the source photo, masters, previews and rows now. */

// ── purchase before generation (migration 048) ──────────────────────────

/** The disclosure the customer must see and accept before paying. The server records the version and refuses without it. */
export interface Disclosure { version: string; text: string }

/** POST /api/v1/gift/sessions/{id}/checkout -> embedded Stripe Checkout for the selected products (catalog prices, a Prodigi shipping quote). */
export interface GiftCheckoutRequest {
  email: string
  shippingAddress: { name: string; line1: string; line2?: string; city: string; state?: string; postcode: string; countryCode: string }
  shippingMethod?: 'Budget' | 'Standard' | 'Express' | 'Overnight'
  /** Must be literally true: the customer saw the Disclosure. */
  disclosureAccepted: true
  /** The version of the Disclosure the page displayed (Disclosure.version from the previous checkout response, or the version your build was approved with).
   *  Required: a missing version answers 400 disclosure_version_required, a different one 409 disclosure_version_mismatch (reload to show the current text).
   *  Checked before any Stripe session is created or reused. */
  disclosureVersion: string
  returnPath: '/gift-wizard' | '/gift-wizard.next.html'
}
export interface GiftCheckoutResponse {
  clientSecret: string
  stripeSessionId: string
  publishableKey: string
  totals: { itemsCents: number; shippingCents: number; totalCents: number }
  /** Per-line price breakdown: regularCents is the approved regular unit price, unitCents what is charged per unit (holiday price, or the card add-on price when addOn is true). totals.itemsCents is exactly the sum of unitCents x copies. */
  lines: Array<{ lineId: string; productId: string; copies: number; regularCents: number; unitCents: number; addOn: boolean }>
  disclosure: Disclosure
}
export type GiftCheckoutError =
  | 'disclosure_required' | 'disclosure_version_required' | 'disclosure_version_mismatch' | 'no_lines' | 'invalid_email' | 'invalid_address' | 'product_not_available' | 'product_not_available_for_artwork'
  | 'fulfilment_unavailable' | 'shipping_quote_failed' | 'order_already_paid' | 'checkout_unavailable' | 'session_not_found'

/** POST /api/v1/gift/orders/confirm { stripeSessionId } -> re-verifies with Stripe (the webhook runs the same code). Idempotent. */
export interface OrderConfirmRequest { stripeSessionId: string }
export interface OrderConfirmResponse { confirmed: boolean; session?: SessionView }

/** POST /api/v1/gift/sessions/{id}/artwork { previewId } -> SessionView. Picks THE artwork; may be changed until approval. */
export interface SelectArtworkRequest { previewId: string }
/** POST /api/v1/gift/sessions/{id}/compositions -> SessionView. Prepares one composition per purchased line from the selected artwork. */
/** POST /api/v1/gift/sessions/{id}/compositions/{lineId}/correct -> SessionView. The ONE free correction per line; 409 correction_limit afterwards (contact Concierge). */
/** POST /api/v1/gift/sessions/{id}/compositions/{compositionId}/approve -> SessionView. */
/** POST /api/v1/gift/sessions/{id}/approve -> SessionView. Every line approved: creates the unlocked My Collection piece and releases the order to production. */
/** POST /api/v1/gift/sessions/{id}/refund-request { reason } -> Concierge request for a full refund; blocks generation and approval until resolved. */
export interface RefundRequestBody { reason?: string }
export interface RefundRequestResponse { requestId: string; state: 'requested'; message: string }

/**
 * GET /api/v1/gift/sessions/{id}/lines/{lineId}/mockup[?compositionId=...] : the watermarked product mockup of a purchased line's CURRENT
 * composition, rendered server-side by the existing Node/Sharp compositor. A visualization only: it authorizes no purchase, approval or fulfilment.
 * `compositionId`, if sent, is the composition the page is showing; a different current one answers 409 stale_composition.
 * identityKey is the stable rendering identity (never a URL): the page may cache by it, and it changes whenever the artwork, composition,
 * attempt, template revision or frozen product configuration changes. `url` is signed and expires at urlExpiresAt; call again to refresh it.
 */
export interface MockupView {
  mugViews?: { front: string; back: string; watermarked: false; urlExpiresAt: string; revision: string }
  contractVersion: 1
  sessionId: string
  lineId: string
  productId: string
  sku: string
  compositionId: string
  attempt: number
  compositionStatus: 'ready' | 'approved'
  sourceArtworkId: string
  templateId: string
  templateRevision: string
  identityKey: string
  geometrySource: 'catalog' | 'frozen' | 'legacy_catalog'          // 'catalog' = a draft (before payment); the other two are the purchased product
  frozenCatalogVersion: string | null
  url: string
  urlExpiresAt: string
  width: number
  height: number
  /** true when an existing mockup with the same identity was re-signed and nothing was rendered. */
  cached: boolean
  /** false for a purchased line (verified payment): the clean product mockup. true is the watermarked view (the free previews, and any unpaid view). */
  watermarked: boolean
  productionPrintFile: false
  purchaseAuthorization: false
  /** Crop and calibration metadata from the compositor (never a browser crop control). */
  crop: Record<string, unknown> | null
  /** Which renderer made the picture: the photographic customer scene, or the calibrated template renderer (the fallback for configurations no scene shows). Additive: older clients ignore it. */
  renderer?: 'scene' | 'artwork' | 'calibrated'
  /** What this picture IS (see PreviewRepresentation): a photograph of the product with the artwork in it, or the artwork exactly as printed in the product's shape with a disclosure. Additive. */
  representation?: PreviewRepresentation['representation']
  physicalProductShown?: boolean
  previewBasis?: PreviewRepresentation['previewBasis']
  disclosureCode?: PreviewRepresentation['disclosureCode']
  disclosure?: string | null
  /** Present when renderer is 'scene': the scene, its renderer revision and how the scene-compatible picture relates to the production picture. Never a URL or a file. */
  scene?: { sceneId: string; revision: string; fit: 'exact' | 'resample'; representationId: string } | null
  /** When renderer is 'calibrated' because no approved scene fits: why, with the measured numbers (null when a scene was used or no scene renderer ran). */
  sceneRefusal?: SceneRefusalView | null
}

// ── RESTORING A SESSION (GET /api/v1/gift/sessions) ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Where the customer was, derived from the server's records ONLY (the browser may remember more, e.g. effects ticked but not yet requested; the server cannot).
 * Names are the server's; the Wizard maps them to its own views:
 *   effects       the photo is accepted, no preview batch has been requested yet
 *   previews      batches exist (generating, partly done or done) and no favorite is chosen
 *   products      a favorite is chosen, no products yet
 *   cart          products are chosen, no order yet
 *   checkout      an order is open and unpaid
 *   compositions  paid: compositions are being made, reviewed or approved one by one
 *   order         approved, with the lab, refund requested, refunded, cancelled or needing attention: read order.state
 */
export type RestoreStep = 'effects' | 'previews' | 'products' | 'cart' | 'checkout' | 'compositions' | 'order'

export interface RestoreResponse {
  contractVersion: typeof GIFT_CONTRACT_VERSION
  /** The customer's most recently used active session, in full (the same view GET /sessions/{id} returns), or null when there is none (start at the photo). */
  current: SessionView | null
  /** What to do next for the current session. null when there is no current session. */
  resume: {
    sessionId: string
    suggestedStep: RestoreStep
    /** Batch indexes that are 'stalled': POST /sessions/{id}/batches/{n}/retry for each (idempotent; resumes only unfinished previews; never reserves or charges). */
    resumeBatches: number[]
    /** Batch indexes that are 'running' right now: poll GET /sessions/{id}; start nothing. */
    runningBatches: number[]
    /** Where the gifts' product-shaped artwork stands, from the durable job state; null when there are no gifts to prepare. resumeNeeded: POST /sessions/{id}/compositions (idempotent) to start or resume. */
    compositions: { state: 'not_started' | 'preparing' | 'stalled' | 'failed' | 'ready'; resumeNeeded: boolean; preparing: string[]; stalled: string[]; failed: string[] } | null
  } | null
  /** Other recent active sessions (newest first), for a "continue or start again" choice. The current session is the first of them. */
  recent: Array<{ sessionId: string; createdAt: string; lastActivityAt: string; expiresAt: string; series: Series | null; orderId: string | null }>
}

// ── PRE-CHECKOUT PERSONALIZED PRODUCT PREVIEW (GET /api/v1/gift/sessions/{id}/product-preview?productId=family:size) ───────────────────────────────────────

/**
 * The selected favorite shown inside a product BEFORE any line, composition, order or payment exists. Always an explicit status, never an unrelated sample:
 *   ready                a WATERMARKED mockup (url is a signed, 15-minute URL of a stored JPEG; renderer 'scene' = the approved photograph with its fixed detail inset, 'calibrated' = the
 *                        calibrated template renderer; fit says whether a few pixels of mirror-extension reached the product's shape)
 *   adaptation_required  the favorite's shape differs from the product's picture shape by more than the free 2% band: an accurate picture needs the real composition step (a bounded
 *                        extension or a new generation, which is paid and customer-approved). Nothing was rendered; show the product's own state, not a sample.
 *   not_available        the product is not purchasable or has no mockup template, or (product_not_available_for_artwork) this owned artwork cannot become it: its shape needs a generated adaptation and the original photograph is no longer kept
 * Errors (non-200): 404 session_not_found; 409 artwork_not_selected (choose a favorite first), order_refunded, refund_pending; 502 mockup_failed; 503 mockup_renderer_unavailable.
 * Never a composition, a production file, an approval, a correction or an authorization to buy; no clean (unwatermarked) image is ever returned.
 */
/**
 * What a preview IS, in data. 'scene': a photograph of the product with the customer's artwork in it (physicalProductShown true). 'artwork_only': where no photograph truthfully shows this exact
 * configuration, the customer's artwork exactly as it will be printed, in the product's shape, with NO product imagery (physicalProductShown false); it carries disclosureCode
 * 'artwork_only_preview' and a default English disclosure the client may replace with its own copy. Both are valid bases for informed approval; neither authorizes a purchase or is a production file.
 */
export interface PreviewRepresentation {
  representation: 'scene' | 'artwork_only' | 'calibrated_template'
  physicalProductShown: boolean
  previewBasis: 'in_situ_mockup' | 'product_shaped_artwork'
  disclosureCode: 'artwork_only_preview' | null
  disclosure: string | null
}
export type ProductPreviewView =
  | {
      contractVersion: typeof GIFT_CONTRACT_VERSION; status: 'ready'; sessionId: string; productId: string; sku: string; favoriteId: string
      /** 'scene': a photograph of the product with the artwork in it. 'artwork': the artwork exactly as printed, in the product's shape, no product imagery (see PreviewRepresentation). 'calibrated': legacy, off by default. */
      renderer: 'scene' | 'artwork' | 'calibrated'; sceneId: string | null; fit: 'exact' | 'resample'; sceneRefusal?: SceneRefusalView | null
      url: string; urlExpiresAt: string; width: number; height: number; cached: boolean
      watermarked: true; productionPrintFile: false; purchaseAuthorization: false
      /**
       * Present for a request with `generationId` (the product-first journey) and, for a LEGACY request (no generationId), only for a mug in the single-panel layout `mug_single_panel_v2`: a mug that is new and unpaid, or that
       * was sold or composed in that layout. A legacy mug made before layouts were recorded keeps its old layout and gets neither field. `beauty` says which display-only beauty photograph (public/gift-wizard/beauty-scenes) may show THIS configuration and
       * why not otherwise; `beautyInput` is the exact artwork the browser must composite into that photograph's mask: the customer's generation for this product (flat products, the card), or for the mug the
       * 2670:1110 full-wrap VIEW (rolled so the primary face is in the middle). Watermarked, signed, never the print file, never a rendered photograph, never the mug's raw 2670 x 1034 band.
       */
      beauty?: import('./beauty-scenes').BeautyRouting
      /** The frame colour this preview was made for (frame products; null otherwise). Part of the cache key: another colour is another preview. */
      frameColor?: string | null
      /** Resolution-limited photographed mugs only; standalone beautyInput remains watermarked. */
      mugViews?: { front: string; back: string; watermarked: false; urlExpiresAt: string; revision: string }
      beautyInput?: { kind: 'generation_picture' | 'mug_full_wrap_view'; url: string; urlExpiresAt: string; width: number; height: number; aspect: number; /** Product-first requests: the generation this input is. Absent on a legacy request, which carries `favoriteId` (the selected favorite the mug was shaped from) instead and has no sha256. */ generationId?: string; sha256?: string; favoriteId?: string; /** Mugs: the one panel's exact place in this view (viewRectPx) and in the print file (rectPx); the reverse is white. */ placement?: import('../print/production-profiles').MugSinglePanelPlacement | import('../print/production-profiles').MugPanoramaPlacement } | null
    } & PreviewRepresentation
  | {
      contractVersion: typeof GIFT_CONTRACT_VERSION; status: 'adaptation_required'; reason: 'shape_needs_composition'; sessionId: string; productId: string; sku: string; favoriteId: string
      /** width / height of the favorite, of the product's picture, and how far apart they are (0.05 = 5%). */
      favoriteAspect: number; pictureAspect: number; extension: number
      /** How the real composition would adapt it: 'deterministic' (bounded extension) or 'generated' (a new generation), or null when unknown. */
      method: 'deterministic' | 'generated' | null
    }
  | {
      /** Only with ?provisional=1, in place of adaptation_required. The whole favorite inside the product on a neutral surround; NOT the final picture (see provisional.finalComposition). */
      contractVersion: typeof GIFT_CONTRACT_VERSION; status: 'provisional'; sessionId: string; productId: string; sku: string; favoriteId: string
      renderer: 'scene' | 'artwork' | 'calibrated'; sceneId: string | null; fit: 'contain'; sceneRefusal?: SceneRefusalView | null
      url: string; urlExpiresAt: string; width: number; height: number; cached: boolean
      watermarked: true; productionPrintFile: false; purchaseAuthorization: false
      provisional: {
        representation: PreviewRepresentation['representation']; physicalProductShown: boolean; previewBasis: PreviewRepresentation['previewBasis']; disclosureCode: PreviewRepresentation['disclosureCode']; disclosure: string | null
        exactArtworkShown: true; cropped: false; distorted: false; surround: 'neutral'
        /** Where the neutral surround is and how much of the picture's height (top_bottom) or width (left_right) each side takes (0.17 = 17%). */
        bars: { sides: 'top_bottom' | 'left_right'; fractionPerSide: number }
        favoriteAspect: number; pictureAspect: number; extension: number
        /** What the real composition after purchase will do: 'generated' (a new generation of the same effect from the customer's photograph at the product's shape, then the customer approves it), 'deterministic' (a bounded extension), or null. */
        finalComposition: 'deterministic' | 'generated' | null
      }
    }
  | { contractVersion: typeof GIFT_CONTRACT_VERSION; status: 'not_available'; reason: 'product_not_available' | 'no_mockup_template' | 'product_not_available_for_artwork'; sessionId: string; productId: string; sku: string | null; favoriteId: string }

/** Why no approved photographic scene shows a configuration (scenes.ts). openingAspect/productAspect/extension are present for the two shape reasons: e.g. fine-art-square 0.9338 against a 1.0 product = 0.0709, beyond the free 2% band. */
export interface SceneRefusalView {
  reason: 'no_scene_for_family' | 'configuration_not_photographed' | 'orientation_not_photographed' | 'shape_needs_extension' | 'shape_incompatible' | 'scene_unavailable' | 'feature_disabled' | 'scene_renderer_absent'
  sceneId?: string; openingAspect?: number; productAspect?: number; extension?: number
}
