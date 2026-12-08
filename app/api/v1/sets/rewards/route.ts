// POST /api/v1/sets/rewards -> start the one complimentary creation an earned achievement grants.
// Ownership and availability are decided here, from the server's own reading of the customer's artwork. The browser then starts the render through the existing
// POST /api/v1/portfolios/{id}/dispatch, exactly as the Studio does.
import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/store/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { createRewardCreation, RedeemError } from '@/lib/sets/redeem'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }) }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })
  try {
    const out = await createRewardCreation(supabaseAdmin, {
      userId: user.id,
      setId: typeof body.setId === 'string' ? body.setId : '',
      edition: typeof body.edition === 'string' ? body.edition : '',
      series: typeof body.series === 'string' ? body.series : null,
      sourceImageRef: typeof body.sourceImageRef === 'string' ? body.sourceImageRef : '',
      aspect: typeof body.aspect_ratio === 'string' ? body.aspect_ratio : '',
      subject: typeof body.subject === 'string' ? body.subject : null,
      requestId: typeof body.requestId === 'string' ? body.requestId : '',
    })
    return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    if (e instanceof RedeemError) return NextResponse.json({ error: e.code }, { status: e.status })
    console.error('[api/v1/sets/rewards] failed', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'reward_unavailable' }, { status: 503 })
  }
}
