// GET /api/v1/sets -> the Sets catalog and every reward for everyone; progress only for the signed-in customer, computed on the server from their own finished artwork.
import { NextResponse } from 'next/server'
import { getUser } from '@/lib/store/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { setsProgress } from '@/lib/sets/store'
import { setsView } from '@/lib/sets/view'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const headers = { 'Cache-Control': 'no-store' }
  const user = await getUser()
  if (!user) return NextResponse.json({ signedIn: false, progressAvailable: false, rewardsEnabled: false, sets: setsView(null) }, { headers })
  try {
    const progress = await setsProgress(supabaseAdmin, user.id)
    return NextResponse.json({ signedIn: true, progressAvailable: true, persisted: progress.persisted, rewardsEnabled: progress.rewardsEnabled, sets: setsView(progress.editions, progress.redemptions) }, { headers })
  } catch (e) {
    console.error('[api/v1/sets] progress unavailable', e instanceof Error ? e.message : e)
    return NextResponse.json({ signedIn: true, progressAvailable: false, rewardsEnabled: false, sets: setsView(null) }, { headers })
  }
}
