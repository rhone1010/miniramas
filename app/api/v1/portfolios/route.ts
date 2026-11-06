// app/api/v1/portfolios/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { createPortfolioCheckout, type PortfolioSeries } from '@/lib/store/portfolio-checkout'
import { PETS_35 } from '@/lib/v1/pets/pets-catalog-35'
import { GROUPS_EFFECTS } from '@/lib/v1/groups/groups-effects'
import { getUser } from '@/lib/store/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { betaCommerceResponse } from '@/lib/free-beta.next'
import { freeBetaMode } from '@/lib/free-beta.next'
import { createBetaPortfolio } from '@/lib/store/beta-portfolio.next'

// GET: list the signed-in user's portfolios (id, series, status).
// Used by My Collection to discover which portfolios to load.
export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ portfolios: [] })

  /* created_at added 2026-09-18. My Collection groups pieces by portfolio and
     the approved board heads each group with the date it was made -- which
     the browser had no way to know, because this route returned everything
     about a portfolio except when it happened. It was already the ORDER BY,
     so the column was being read and then dropped on the way out. */
  const { data, error } = await supabaseAdmin
    .from('portfolios')
    .select('id, series, size, status, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
  if (error) {
    console.error('[api/v1/portfolios] list failed', error.message)
    return NextResponse.json({ portfolios: [] })
  }
  return NextResponse.json({ portfolios: data ?? [] })
}

const BAD_REQUEST = [
  'portfolio_purchase_requires_user', 'portfolio_empty_selection',
  'portfolio_over_capacity', 'portfolio_source_image_required', 'price_mismatch',
]
const VALID_SERIES = new Set<PortfolioSeries>(['portraits', 'halloween', 'groups', 'pets'])

export async function POST(req: NextRequest) {
  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  if (body.beta === true && !freeBetaMode()) return NextResponse.json({ error: 'beta_studio_closed' }, { status: 403 })
  if (body.beta !== true) {
    const betaBlocked = betaCommerceResponse()
    if (betaBlocked) return betaBlocked
  }

  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'portfolio_purchase_requires_user' }, { status: 401 })

  const series = typeof body.series === 'string' ? body.series : ''
  if (!VALID_SERIES.has(series as PortfolioSeries)) {
    return NextResponse.json({ error: 'portfolio_invalid_series' }, { status: 400 })
  }

  if (series === 'pets' && (!Array.isArray(body.selectedEffectIds) ||
      body.selectedEffectIds.some((id: unknown) => typeof id !== 'string' || !Object.hasOwn(PETS_35, id)))) {
    return NextResponse.json({ error: 'unknown_pets_effect' }, { status: 400 })
  }

  if (series === 'groups' && (!Array.isArray(body.selectedEffectIds) ||
      new Set(body.selectedEffectIds).size !== body.selectedEffectIds.length ||
      body.selectedEffectIds.some((id: unknown) => typeof id !== 'string' || !Object.hasOwn(GROUPS_EFFECTS, id)))) {
    return NextResponse.json({ error: 'unknown_groups_effect' }, { status: 400 })
  }

  try {
    const args = {
      userId: user.id,
      series: series as PortfolioSeries,
      skipRedirect: body.skip_redirect === true,
      selectedEffectIds: Array.isArray(body.selectedEffectIds) ? body.selectedEffectIds : [],
      sourceImageRef: typeof body.sourceImageRef === 'string' ? body.sourceImageRef : '',
      returnUrl: series === 'groups' ? `${req.nextUrl.origin}/groups` : typeof body.returnUrl === 'string' ? body.returnUrl : '',
      clientPriceUsd: Number(body.clientPriceUsd),
      /* THE CLIENT ALWAYS SENT THESE. This route read five fields and
         dropped the rest on the floor, so the pose step chose a pose that
         reached nothing and every piece came out 1:1 whatever the aspect
         step said. They are now recorded on the portfolio for every size;
         only a purchased portfolio reads them back at render, so 4/8/16
         output is unchanged. */
      pose: typeof body.pose === 'string' ? body.pose : null,
      aspectRatio: typeof body.aspect_ratio === 'string' ? body.aspect_ratio : null,
      subject: typeof body.subject === 'string' ? body.subject : null,
    }
    if (body.beta === true) return NextResponse.json(await createBetaPortfolio(args, typeof body.requestId === 'string' ? body.requestId : ''))
    const result = await createPortfolioCheckout(args)
    /* The client mounts this in its own checkout modal instead of
       navigating to a Stripe page. The stage is a static HTML file with no
       build step, so the publishable key can only reach the browser in a
       response -- same arrangement as credits/purchase. It is the one Stripe
       key meant to be public; the secret key never leaves the server.
       sessionId is what the in-modal completion path verifies by. */
    return NextResponse.json({
      clientSecret:   result.clientSecret,
      publishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLIC_KEY || '',
      sessionId:      result.sessionId,
      portfolioId:    result.portfolioId,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[api/v1/portfolios] failed', msg)
    if (BAD_REQUEST.some((p) => msg.startsWith(p)) ||
        (body.beta === true && (msg.startsWith('portfolio_invalid_') || msg === 'format_not_allowed'))) {
      return NextResponse.json({ error: msg }, { status: 400 })
    }
    return NextResponse.json({ error: 'portfolio_checkout_failed', message: msg }, { status: 500 })
  }
}
