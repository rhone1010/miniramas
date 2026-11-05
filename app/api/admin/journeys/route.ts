// app/api/admin/journeys/route.ts
//
// Read-only data for the Journey explorer in the Marketing tab. Admin only: the server-side session check
// runs first, before the query string is even read. Anyone without an Admin session gets 401 and nothing else.
// Returns aggregates only (migration 065): no visitor, session, email or owner identifier.

import { NextRequest, NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin/auth'
import { parseJourneyQuery } from '@/lib/admin/journey-params'
import { loadJourney } from '@/lib/admin/journey-data'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(req: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE })

  const parsed = parseJourneyQuery(new URL(req.url).searchParams)
  if (!parsed.ok) return NextResponse.json({ error: 'bad_query', field: parsed.field }, { status: 400, headers: NO_STORE })

  return NextResponse.json(await loadJourney(parsed.value), { headers: NO_STORE })
}
