// app/api/v1/creation-jobs/route.ts
//
// GET — returns all active creation batches for the authenticated user.
//
// "Active" means any batch where at least one job is queued, creating,
// failed, or ready-but-unrevealed. Used by the floating creation indicator
// and the My Treasures section.
//
// Query params:
//   batchId (optional) — return a single batch summary instead of all active
//
// Response:
//   { batches: BatchSummary[] }   (or { batch: BatchSummary | null } when batchId given)
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse }              from 'next/server'
import { getUser }                                from '@/lib/store/auth'
import { getBatchSummary, listActiveBatchesForOwner } from '@/lib/store/creation-batch'

export async function GET(req: NextRequest) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })

  const batchId = req.nextUrl.searchParams.get('batchId')

  try {
    if (batchId) {
      const batch = await getBatchSummary(batchId, user.id)
      return NextResponse.json({ batch })
    }

    const batches = await listActiveBatchesForOwner(user.id)
    return NextResponse.json({ batches })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[api/v1/creation-jobs GET] failed', msg)
    return NextResponse.json({ error: 'creation_jobs_read_failed', message: msg }, { status: 500 })
  }
}
