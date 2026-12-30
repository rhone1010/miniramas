// app/api/v1/creation-jobs/[jobId]/execute/route.ts
//
// Internal endpoint: execute a single creation job end-to-end.
//
// Guarded by CRON_SECRET (checkInternalAuth). Never called by browsers.
// Called by activateCreationBatch (fire-and-forget) immediately after the
// batch fan-out creates the job rows.
//
// In Vercel's Node.js serverless runtime, each fire-and-forget fetch to this
// route starts an independent function invocation that runs for up to
// maxDuration seconds, decoupled from the webhook invocation that triggered it.
//
// Recovery: if this route was never reached (network error, cold-start race),
// the job remains in 'queued' state and the reconcile cron or a manual admin
// call can re-trigger it. The cron at /api/v1/creation-jobs/poll picks up
// stale 'queued' jobs after STALE_THRESHOLD_MS.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse }  from 'next/server'
import { checkInternalAuth }          from '@/lib/store/internal-auth'
import { dispatchCreationJob }        from '@/lib/store/creation-job-dispatch'

export const runtime     = 'nodejs'
export const maxDuration = 300   // NB2 ~30-60s × retry + upload

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const auth = checkInternalAuth(req)
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { jobId } = await params

  try {
    await dispatchCreationJob(jobId)
    return NextResponse.json({ dispatched: true, jobId })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[api/v1/creation-jobs/execute] failed', jobId, msg)
    return NextResponse.json({ error: 'execution_failed', message: msg }, { status: 500 })
  }
}
