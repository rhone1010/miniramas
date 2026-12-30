// app/api/v1/creation-jobs/poll/route.ts
//
// Cron / reconcile endpoint: picks up creation_jobs that are stuck in 'queued'
// and kicks them off via the execute route.
//
// Called by Vercel Cron (or manually) on a schedule (e.g. every 2 minutes).
// Guarded by CRON_SECRET.
//
// A job is "stale queued" when:
//   - status = 'queued'
//   - created_at < now() - STALE_THRESHOLD_MS
//
// This covers the case where the fire-and-forget kick-off in activateCreationBatch
// failed (network error, cold-start race, missing CRON_SECRET at fan-out time).
//
// Max dispatch per poll: BATCH_SIZE (prevents a single cron tick from saturating
// the Replicate API). Jobs are ordered oldest-first (FIFO).
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse }  from 'next/server'
import { checkInternalAuth }          from '@/lib/store/internal-auth'
import { supabaseAdmin }              from '@/lib/supabase'
import { internalBaseUrl, internalHeaders } from '@/lib/store/internal-fetch'

export const runtime = 'nodejs'

const STALE_THRESHOLD_MS = 2 * 60 * 1000   // 2 minutes
const BATCH_SIZE         = 5                // max concurrent dispatches per poll

export async function POST(req: NextRequest) {
  const auth = checkInternalAuth(req)
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const staleAt = new Date(Date.now() - STALE_THRESHOLD_MS).toISOString()

  const { data: staleJobs, error: queryErr } = await supabaseAdmin
    .from('creation_jobs')
    .select('id')
    .eq('status', 'queued')
    .lt('created_at', staleAt)
    .order('created_at', { ascending: true })
    .limit(BATCH_SIZE)
  if (queryErr) {
    return NextResponse.json({ error: `poll_query_failed: ${queryErr.message}` }, { status: 500 })
  }

  const jobs = staleJobs ?? []
  if (jobs.length === 0) {
    return NextResponse.json({ dispatched: 0, message: 'no stale jobs' })
  }

  const baseUrl      = internalBaseUrl()
  const cronSecret   = process.env.CRON_SECRET!
  const execHeaders  = internalHeaders({ 'Authorization': `Bearer ${cronSecret}`, 'Content-Type': 'application/json' })

  const dispatched: string[] = []
  const failed:     string[] = []

  await Promise.allSettled(jobs.map(async (job) => {
    try {
      const res = await fetch(`${baseUrl}/api/v1/creation-jobs/${job.id}/execute`, {
        method: 'POST', headers: execHeaders,
      })
      if (res.ok) dispatched.push(job.id)
      else failed.push(job.id)
    } catch {
      failed.push(job.id)
    }
  }))

  console.log(`[creation-jobs/poll] dispatched=${dispatched.length} failed=${failed.length}`)
  return NextResponse.json({ dispatched: dispatched.length, failed: failed.length })
}

// Alias: Vercel Cron uses GET by convention.
export const GET = POST
