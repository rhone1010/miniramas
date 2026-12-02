import { isGroupsFormat } from '@/lib/v1/groups/groups-effects'
// lib/store/portfolio-checkout.ts
// Fixed-size Portfolio pricing. Reuses four live Stripe SKUs
// (single, basket_discover_5, basket_discover_10, basket_discover_20)
// with updated effect counts: 1, 4, 8, 16.
//
// SIZE 1 IS A PORTFOLIO OF ONE, as of 2026-09-09. It used to route through
// the original single-craft checkout (/api/v1/checkout, skuId:'single'),
// which is where the 13 historical paid singles went: 10 of their
// entitlements are still stranded at 'pending' and the return page 404s.
// It now uses the same payment -> activation -> dispatch -> render
// machinery as 4/8/16, and differs in exactly one recorded fact --
// portfolios.delivery = 'purchased' -- which means its piece is bought
// outright and renders already unlocked. It still buys the SAME 'single'
// SKU at the same 299, so nothing changes in Stripe. The historical rows
// stay distinguishable because they have no portfolios row at all; this
// PR does not touch them.
//
// Hard cap: 16 effects max per purchase this release.
// Checkout requires selectedEffectIds.length to exactly match one of
// {4, 8, 16} — no rounding, no padding. CUI/Curator fills any
// remainder before checkout fires.
//
// resolveSelectionOffer works for ANY count (used during browsing to
// show tier context). Only createPortfolioCheckout rejects non-exact.

import { getStripe, getAppUrl } from './stripe'
import { createBrandedSession } from './stripe-branding'
import { supabaseAdmin } from '@/lib/supabase'
import { isPortraitOutputAspect } from '@/lib/v1/portraits/portraits-shared'
import crypto from 'crypto'
import { GROUPS_PACKAGES, type GroupsPackageCount } from '@/lib/v1/groups/groups-commerce'

export type PortfolioSeries = 'portraits' | 'halloween' | 'groups' | 'pets'

export type Tier = 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4'

export type Delivery = 'preview' | 'purchased'

export interface SelectionOffer {
  count: number
  tier: Tier | null
  skuId: string | null
  priceUsd: number
  includedUnlocks: number
  delivery: Delivery
}

/* Fixed purchase sizes, mapped to live SKU rows. Stripe prices are unchanged.
   DELIVERY IS DATA HERE, not a conditional. This table is the single place
   where a size decides what kind of product it is; every reader downstream
   asks portfolios.delivery instead of counting items. That is the whole point
   of the column -- one boundary, no `size === 1` scattered through the
   activation, render, status and client paths.

   Size 1 carries no included unlocks because there is nothing to unlock: the
   piece is bought outright, so activatePortfolio mints zero entitlements and
   the render stamps it unlocked from the start. */
/* One artwork is $1.99 in every Series. It is charged from this constant, not from the SKU row's Stripe price,
   because the SKU rows are shared data and still carry the older single-artwork prices. */
export const STUDIO_ARTWORK_CENTS = 199

const PORTFOLIO_SIZES: Array<{
  count: number; tier: Tier; skuId: string; priceCents: number; unlocks: number; delivery: Delivery
}> = [
  { count: 1,  tier: 'tier_1', skuId: 'single',              priceCents: STUDIO_ARTWORK_CENTS,  unlocks: 0, delivery: 'purchased' },
  { count: 4,  tier: 'tier_2', skuId: 'basket_discover_5',   priceCents: 499,  unlocks: 1, delivery: 'preview'   },
  { count: 8,  tier: 'tier_3', skuId: 'basket_discover_10',  priceCents: 799,  unlocks: 1, delivery: 'preview'   },
  { count: 16, tier: 'tier_4', skuId: 'basket_discover_20',  priceCents: 1299, unlocks: 2, delivery: 'preview'   },
]

/* FRAMING AND ASPECT ARE SEPARATE CONCERNS. An earlier cut of this file
   mapped the customer's aspect onto a framing -- 3:4 became 'statuesque' --
   because portraits/generate derived aspect from framing and that looked
   like the only lever available. It was the wrong lever: framing selects the
   verbatim composition block that describes the SUBJECT, and swapping it
   changed how a piece was composed for a customer who had only picked a
   canvas shape. It also could not express 4:3 at all, because no framing
   produces it.

   Ruled 2026-09-09: Discovery has no framing step. All three of its aspect
   choices -- Square 1:1, Portrait 3:4, Landscape 4:3 -- use the Bust
   composition block, which is exactly what renderOnePortfolioItem has always
   sent. So framing is a constant here, and the canvas is carried on its own
   as output_aspect_ratio. */
const PURCHASED_FRAMING = 'bust'

/* The Format step's options and nothing else. An unrecognised value records
   null rather than guessing -- null means "not captured", and the render then
   falls through to the framing-derived aspect exactly as every piece did
   before any of this existed.

   THE LIST IS NO LONGER WRITTEN TWICE. It was three literals here and three
   in PORTRAIT_OUTPUT_ASPECTS, which is how Mobile could be offered by the
   client and silently recorded as null: two lists, one of them updated.
   There is one list now, and it is the render's own. */
export function normalizeAspectChoice(aspectRatio: string | null | undefined): string | null {
  if (isPortraitOutputAspect(aspectRatio)) return aspectRatio
  if (aspectRatio) {
    console.warn(`[portfolio-checkout] unrecognised aspect ${aspectRatio} -- recording null`)
  }
  return null
}

const VALID_COUNTS = new Set(PORTFOLIO_SIZES.map((s) => s.count))

/**
 * Returns the offer for a given selection count. Works for any count
 * (browsing context). For counts between fixed sizes, returns the tier
 * the user would reach if they filled up to the next size. For count 0,
 * returns a null-tier empty offer.
 */
export function resolveSelectionOffer(count: number, series?: PortfolioSeries): SelectionOffer {
  if (series === 'groups') {
    const size = [1, 4, 8, 16].find(n => n >= count) ?? 16
    const pkg = GROUPS_PACKAGES[size as GroupsPackageCount]
    return count <= 0
      ? { count, tier: null, skuId: null, priceUsd: 0, includedUnlocks: 0, delivery: 'preview' }
      : { count, tier: PORTFOLIO_SIZES.find(s => s.count === size)!.tier,
          skuId: pkg.skuId, priceUsd: (size === 1 ? STUDIO_ARTWORK_CENTS : pkg.priceCents) / 100,
          includedUnlocks: pkg.includedUnlocks, delivery: count === 1 ? 'purchased' : 'preview' }
  }
  if (count <= 0) {
    return { count, tier: null, skuId: null, priceUsd: 0, includedUnlocks: 0, delivery: 'preview' }
  }

  // Exact match — the purchase sizes
  const exact = PORTFOLIO_SIZES.find((s) => s.count === count)
  if (exact) {
    return {
      count: exact.count,
      tier: exact.tier,
      skuId: exact.skuId,
      priceUsd: exact.priceCents / 100,
      includedUnlocks: exact.unlocks,
      delivery: exact.delivery,
    }
  }

  // Between sizes — find the next size up (the tier the user is working toward)
  const nextUp = PORTFOLIO_SIZES.find((s) => s.count > count)
  if (nextUp) {
    return {
      count,
      tier: nextUp.tier,
      skuId: nextUp.skuId,
      priceUsd: nextUp.priceCents / 100,
      includedUnlocks: nextUp.unlocks,
      /* A browsing offer for an in-between count describes the bundle the
         customer would reach by filling up, so it takes that bundle's
         delivery -- never 'purchased', which belongs to an exact size of 1. */
      delivery: nextUp.delivery,
    }
  }

  // Above max (shouldn't happen with cap at 16, but be safe)
  const last = PORTFOLIO_SIZES[PORTFOLIO_SIZES.length - 1]
  return {
    count,
    tier: last.tier,
    skuId: last.skuId,
    priceUsd: last.priceCents / 100,
    includedUnlocks: last.unlocks,
    delivery: last.delivery,
  }
}

export interface CreatePortfolioCheckoutArgs {
  userId: string
  series: PortfolioSeries
  selectedEffectIds: string[]
  sourceImageRef: string
  returnUrl: string
  clientPriceUsd: number // never trusted, checked against server resolve
  /* The composition steps. The client has always sent these and this
     function has always ignored them; they are now recorded on the
     portfolio. Optional because a caller that omits them is not an error --
     null records "not captured", which is the honest state. */
  pose?: string | null
  aspectRatio?: string | null
  subject?: string | null
  skipRedirect?: boolean
}

export interface CreatePortfolioCheckoutResult {
  /* EMBEDDED, NOT HOSTED. The session is drawn inside Discovery's own
     checkout modal over the Aspect Ratio screen, so there is no Stripe page
     to send anyone to: an embedded session carries a client secret and its
     url is null. sessionId travels with it because the in-modal completion
     path verifies the purchase by it, exactly as the return_url path does. */
  clientSecret: string
  sessionId: string
  purchaseId: string
  portfolioId: string
}

/* Where Stripe sends the customer back to.
 *
 * OPEN-REDIRECT GUARD. returnUrl arrives from the browser, so an attacker
 * who can set it must not be able to point our success_url at a host they
 * control. Anything that is not ours falls back to APP_URL.
 *
 * "Ours" includes subdomains as of 2026-09-08. Discovery is served from
 * discovery.litenco.com while APP_URL is litenco.com, so exact-origin
 * matching rejected every Discovery return and sent the customer to
 * APP_URL/collections instead — a path that does not exist, on a host that
 * is not Discovery. The portfolio rendered and was never shown, because
 * nothing on that page knows how to look for it.
 *
 * The subdomain test requires the leading dot, which is the whole of the
 * protection: litenco.com.evil.com ends with ".evil.com" and evillitenco.com
 * ends with nothing of ours, so both fail. Protocol must match as well, so
 * an https deployment cannot be talked into returning over http.
 *
 * Exported for test only.
 */
export function safeReturnBase(returnUrl: string | undefined, appUrl: string): string {
  if (!returnUrl) return `${appUrl}/collections`
  try {
    const u = new URL(returnUrl)
    const app = new URL(appUrl)
    if (u.protocol !== app.protocol) return `${appUrl}/collections`
    const sameHost  = u.host === app.host
    const subdomain = u.hostname.endsWith(`.${app.hostname}`)
    if (!sameHost && !subdomain) return `${appUrl}/collections`
    return `${u.origin}${u.pathname}`
  } catch {
    return `${appUrl}/collections`
  }
}

function appendQuery(url: string, query: string): string {
  return url.includes('?') ? `${url}&${query}` : `${url}?${query}`
}

export async function createPortfolioCheckout(
  args: CreatePortfolioCheckoutArgs,
): Promise<CreatePortfolioCheckoutResult> {
  if (!args.userId) throw new Error('portfolio_purchase_requires_user')
  if (!Array.isArray(args.selectedEffectIds) || args.selectedEffectIds.length === 0) {
    throw new Error('portfolio_empty_selection')
  }
  if (!args.sourceImageRef) throw new Error('portfolio_source_image_required')
  if (args.series === 'groups' && !isGroupsFormat(args.aspectRatio)) throw new Error('format_not_allowed')

  const count = args.selectedEffectIds.length
  if (!VALID_COUNTS.has(count)) {
    throw new Error(`portfolio_invalid_size: got ${count}, must be one of ${[...VALID_COUNTS].join(', ')}`)
  }

  const offer = resolveSelectionOffer(count, args.series)
  const serverCents = Math.round(offer.priceUsd * 100)
  const clientCents = Math.round(args.clientPriceUsd * 100)
  if (clientCents !== serverCents) {
    throw new Error(`price_mismatch: client=${clientCents} server=${serverCents}`)
  }

  const appUrl = getAppUrl()
  const stripe = getStripe()
  // Groups returnUrl is set from the request origin by the authenticated route.
  const base = args.series === 'groups' ? args.returnUrl : safeReturnBase(args.returnUrl, appUrl)
  /* ONE URL, NO CANCEL. An embedded session takes a single return_url in
     place of success_url and cancel_url -- the same shape credits/purchase
     already ships. Closing the modal is the cancel: the session expires by
     itself and the pending purchase row is never confirmed.

     The return_url is only used for payment methods that have to leave the
     page to finish -- Klarna, Cash App Pay, Amazon Pay. Card and Link
     complete inside the modal and never navigate. The URL is exactly the
     one success_url carried, so a redirect lands on the portfolio_paid
     handler #169 already runs. portfolio_canceled had no reader in the
     client and goes with cancel_url. */
  const returnUrl = appendQuery(base, 'portfolio_paid=1&session_id={CHECKOUT_SESSION_ID}')

  // Look up the live Stripe price ID from the SKU row.
  const { data: sku, error: skuErr } = await supabaseAdmin
    .from('skus')
    .select('stripe_price_id')
    .eq('id', offer.skuId!)
    .single()
  if (skuErr || !sku?.stripe_price_id) {
    throw new Error(`sku_lookup_failed: ${offer.skuId} ${skuErr?.message ?? 'no stripe_price_id'}`)
  }

  const session = await createBrandedSession(stripe, {
    mode: 'payment',
    /* PROBED BEFORE IT SHIPPED (2026-09-10, test mode, basket_discover_5).
       'if_required' keeps all five methods the hosted page offered --
       card, klarna, link, cashapp, amazon_pay -- and completes card and
       Link in the modal. 'never' was also probed and silently dropped
       klarna, cashapp and amazon_pay, which would have removed three
       payment options customers are offered today. */
    ui_mode: 'embedded',
    redirect_on_completion: 'if_required',
    return_url: returnUrl,
    line_items: [offer.count === 1
      ? { price_data: { currency: 'usd', unit_amount: STUDIO_ARTWORK_CENTS, product_data: { name: 'LITEN & Co studio artwork' } }, quantity: 1 }
      : { price: sku.stripe_price_id, quantity: 1 }],
    metadata: {
      kind: 'portfolio',
      series: args.series,
      userId: args.userId,
      count: String(offer.count),
      skuId: offer.skuId!,
    },
  })
  /* An embedded session carries a client secret and never a url. Without
     one the modal would open on nothing, so refuse here -- before any
     purchase or portfolio row is written. */
  if (!session.client_secret) throw new Error('stripe_session_missing_secret')

  const { data: purchaseRow, error: purchaseErr } = await supabaseAdmin
    .from('purchases')
    .insert({
      user_id: args.userId,
      guest_email: null,
      sku_id: offer.skuId,
      stripe_session_id: session.id,
      amount_cents: serverCents,
      status: 'pending',
    })
    .select()
    .single()
  if (purchaseErr) throw new Error(`purchase_insert_failed: ${purchaseErr.message}`)
  const purchaseId: string = purchaseRow.id

  const { data: portfolioRow, error: portfolioErr } = await supabaseAdmin
    .from('portfolios')
    .insert({
      purchase_id: purchaseId,
      user_id: args.userId,
      series: args.series,
      size: offer.count,
      status: 'pending',
      free_unlocks: offer.includedUnlocks,
      source_image: args.sourceImageRef,
      composition: { skip_redirect: args.skipRedirect === true },
      /* The one place a size becomes a kind. Everything downstream reads
         this column instead of counting items. */
      delivery: offer.delivery,
      pose: args.pose ?? null,
      framing: PURCHASED_FRAMING,
      aspect_ratio: args.series === 'groups'
        ? args.aspectRatio
        : normalizeAspectChoice(args.aspectRatio),
      subject: args.subject ?? null,
    })
    .select()
    .single()
  if (portfolioErr) throw new Error(`portfolio_insert_failed: ${portfolioErr.message}`)
  const portfolioId: string = portfolioRow.id

  const itemRows = args.selectedEffectIds.map((effectId, slot) => ({
    portfolio_id: portfolioId,
    slot,
    preset: effectId,
    status: 'pending',
  }))
  const { error: itemErr } = await supabaseAdmin.from('portfolio_items').insert(itemRows)
  if (itemErr) throw new Error(`portfolio_item_insert_failed: ${itemErr.message}`)

  console.log(
    `[createPortfolioCheckout] ${args.series} ${offer.count}pc sku=${offer.skuId} ` +
    `delivery=${offer.delivery} framing=${PURCHASED_FRAMING} aspect=${normalizeAspectChoice(args.aspectRatio) ?? 'none'} ` +
    `pose=${args.pose ?? 'none'} portfolio=${portfolioId}`,
  )
  return { clientSecret: session.client_secret, sessionId: session.id, purchaseId, portfolioId }
}

export async function activatePortfolio(purchaseId: string): Promise<void> {
  const { error } = await supabaseAdmin.rpc('activate_discovery_portfolio', { p_purchase: purchaseId })
  if (error) throw new Error(`portfolio_activation_failed: ${error.message}`)

  /* ACTIVATION SETS STATE. IT DOES NOT SCHEDULE.
     A per-item dispatch loop used to sit here, firing one unawaited POST per
     item from inside the Stripe webhook. It had stopped working twice over:
     items/render is secret-gated and the loop sent no Authorization, so every
     request answered 401 — and a 401 is a response rather than a throw, so
     the .catch() never fired and nothing was logged. Underneath that, the
     webhook has no maxDuration and may be frozen once its response is sent,
     so requests it does not await are not requests that get made.

     It is removed rather than repaired. The authenticated client dispatch
     route (/portfolios/[portfolioId]/dispatch) is the primary scheduler and
     the cron poller is recovery; giving this its Authorization header back
     would make a second primary scheduler out of the least reliable caller in
     the system. Anything the client misses is what cron is for.

     'generating' is the whole contract: it is what dispatch and the poller
     both select on, and it is the proof the purchase was confirmed. */
  console.log(`[activatePortfolio] purchase=${purchaseId} activated`)
}
