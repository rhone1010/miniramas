// lib/store/creation-batch.ts
//
// Creation batch fan-out for Rev 16.
//
// Called by the webhook handler AFTER verified payment. Creates one
// independent logical creation job per paid basket line. Idempotent:
// a duplicate webhook delivery sees the batch already exists and skips
// re-dispatch (the unique index on order_line_id + generation_intent_version
// guards against duplicate job rows).
//
// Job completion write-back (marking a job 'ready', persisting the asset
// ref, creating the treasure row) is handled by the generation pipeline
// callback — not this file. This file only fans out job rows and queues them.
//
// Recovery: if the fan-out fails partway, a reconcile pass can call
// activateCreationBatch again for the same orderId — the idempotency key
// prevents double-dispatch.

import { supabaseAdmin }  from '@/lib/supabase'
import type {
  CreationBatch,
  BatchCounts,
  BatchSummary,
  BatchJobSummary,
  JobStatus,
} from './creation-types'
import crypto from 'crypto'
import { internalBaseUrl, internalHeaders } from './internal-fetch'

// ── activateCreationBatch ──────────────────────────────────────────────────
//
// Entry point from the webhook handler. `orderId` references a row in
// `creation_orders`. If the batch already exists for this order, skips.

export async function activateCreationBatch(orderId: string): Promise<CreationBatch | null> {
  // ── Read the order ─────────────────────────────────────────────────────
  const { data: order, error: orderErr } = await supabaseAdmin
    .from('creation_orders')
    .select('id, owner_id, basket_id, payment_status, quote_snapshot')
    .eq('id', orderId)
    .maybeSingle()
  if (orderErr) throw new Error(`batch_order_read_failed: ${orderErr.message}`)
  if (!order) throw new Error(`batch_order_not_found: ${orderId}`)
  if (order.payment_status !== 'paid') {
    // Not yet confirmed — do not dispatch.
    console.warn(`[activateCreationBatch] order ${orderId} not paid, skipping`)
    return null
  }

  // ── Idempotency: check if batch already exists ─────────────────────────
  const { data: existingBatch } = await supabaseAdmin
    .from('creation_batches')
    .select('*')
    .eq('order_id', orderId)
    .maybeSingle()
  if (existingBatch) {
    // Already dispatched — return existing batch (safe replay).
    return dbRowToBatch(existingBatch)
  }

  // ── Read basket lines ──────────────────────────────────────────────────
  if (!order.basket_id) throw new Error(`batch_order_missing_basket: ${orderId}`)
  const { data: lineRows, error: linesErr } = await supabaseAdmin
    .from('creation_basket_lines')
    .select('*')
    .eq('basket_id', order.basket_id)
    .order('created_at', { ascending: true })
  if (linesErr) throw new Error(`batch_lines_read_failed: ${linesErr.message}`)
  if (!lineRows || lineRows.length === 0) {
    throw new Error(`batch_no_lines_found: basketId=${order.basket_id}`)
  }

  // ── Create batch row ───────────────────────────────────────────────────
  const { data: batchRow, error: batchErr } = await supabaseAdmin
    .from('creation_batches')
    .insert({
      order_id:   orderId,
      owner_id:   order.owner_id,
      submitted_at: new Date().toISOString(),
    })
    .select()
    .single()
  if (batchErr) throw new Error(`batch_insert_failed: ${batchErr.message}`)
  const batchId: string = batchRow.id

  // ── Fan out one job per line ───────────────────────────────────────────
  // The unique index (order_line_id, generation_intent_version) prevents
  // duplicate rows from concurrent or repeated calls.
  const jobRows = lineRows.map((line: any) => ({
    id:                       crypto.randomUUID(),
    batch_id:                 batchId,
    order_line_id:            line.id,
    generation_intent_version: 1,
    config_snapshot: {
      cabinetId:     line.cabinet_id,
      effectId:      line.effect_id,
      variantId:     line.variant_id ?? null,
      configVersion: line.configuration_version ?? 1,
      sourceRefs:    line.source_ref_snapshot ?? [],
      config:        line.configuration_snapshot ?? {},
    },
    status:   'queued',
    attempts: 0,
  }))

  const { error: jobsErr } = await supabaseAdmin
    .from('creation_jobs')
    .insert(jobRows)
  if (jobsErr) {
    // If this is a unique-violation, the jobs already exist — safe to
    // continue. Any other error is a real failure.
    if (!jobsErr.message.includes('unique') && !jobsErr.message.includes('duplicate')) {
      throw new Error(`batch_jobs_insert_failed: ${jobsErr.message}`)
    }
    console.warn(`[activateCreationBatch] jobs already exist for batch ${batchId}, skipping insert`)
  }

  // ── Update batch with job IDs ──────────────────────────────────────────
  const jobIds = jobRows.map((j) => j.id)
  const { error: updateErr } = await supabaseAdmin
    .from('creation_batches')
    .update({ logical_job_ids: jobIds })
    .eq('id', batchId)
  if (updateErr) {
    console.warn(`[activateCreationBatch] failed to update job IDs on batch ${batchId}:`, updateErr.message)
  }

  // ── Kick off each job via the internal execute route ──────────────────
  // Each fetch starts an independent Vercel function invocation (maxDuration
  // 300s) decoupled from this webhook invocation. The fire-and-forget pattern
  // means the webhook returns quickly; rendering runs concurrently.
  //
  // If a kick-off fetch fails (network, cold-start race), the job stays
  // 'queued' and the reconcile cron at /api/v1/creation-jobs/poll picks it up
  // after STALE_THRESHOLD_MS. Recovery is safe — dispatchCreationJob is
  // idempotent on queued status.
  const baseUrl = internalBaseUrl()
  const cronSecret = process.env.CRON_SECRET
  const executeHeaders = cronSecret
    ? internalHeaders({ 'Authorization': `Bearer ${cronSecret}`, 'Content-Type': 'application/json' })
    : null

  for (const jobRow of jobRows) {
    console.log(
      `[activateCreationBatch] kicking off job=${jobRow.id}`,
      `cabinet=${jobRow.config_snapshot.cabinetId}`,
      `effect=${jobRow.config_snapshot.effectId}`,
      `batch=${batchId}`,
    )
    if (!executeHeaders) {
      console.warn('[activateCreationBatch] CRON_SECRET not set — job will not be auto-dispatched; reconcile cron required')
      continue
    }
    // Fire-and-forget: starts a new independent Vercel function invocation.
    void fetch(`${baseUrl}/api/v1/creation-jobs/${jobRow.id}/execute`, {
      method:  'POST',
      headers: executeHeaders,
    }).catch((err: Error) => {
      console.error(`[activateCreationBatch] execute kick-off failed job=${jobRow.id}:`, err.message)
    })
  }

  console.log(`[activateCreationBatch] batch=${batchId} order=${orderId} jobs=${jobRows.length}`)
  return dbRowToBatch(batchRow)
}

// ── markJobReady ───────────────────────────────────────────────────────────
//
// Called by the generation pipeline when a job completes successfully.
// Creates the treasure row and flips the job to 'ready'.
// Idempotent: if the treasure already exists, skips insertion.

export async function markJobReady(args: {
  jobId:             string
  outputRef:         string
  nativeAspectRatio: string
}): Promise<void> {
  // Read job to get owner and line reference.
  const { data: job, error: jobErr } = await supabaseAdmin
    .from('creation_jobs')
    .select('id, batch_id, order_line_id, status, config_snapshot')
    .eq('id', args.jobId)
    .maybeSingle()
  if (jobErr) throw new Error(`mark_ready_job_read_failed: ${jobErr.message}`)
  if (!job) throw new Error(`mark_ready_job_not_found: ${args.jobId}`)
  if (job.status === 'ready') return  // idempotent

  // Get owner from batch.
  const { data: batch } = await supabaseAdmin
    .from('creation_batches')
    .select('owner_id')
    .eq('id', job.batch_id)
    .maybeSingle()
  if (!batch) throw new Error(`mark_ready_batch_not_found: ${job.batch_id}`)

  const snap = job.config_snapshot as any

  // Flip job status.
  const { error: flipErr } = await supabaseAdmin
    .from('creation_jobs')
    .update({
      status:     'ready',
      output_ref: args.outputRef,
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id)
    .neq('status', 'ready')  // guard against concurrent winners
  if (flipErr) throw new Error(`mark_ready_job_flip_failed: ${flipErr.message}`)

  // Create treasure row (idempotent via unique job_id constraint).
  const { error: treasureErr } = await supabaseAdmin
    .from('creation_treasures')
    .insert({
      owner_id:           batch.owner_id,
      job_id:             job.id,
      order_line_id:      job.order_line_id,
      cabinet_id:         snap.cabinetId,
      asset_ref:          args.outputRef,
      native_aspect_ratio: args.nativeAspectRatio,
      ready_at:           new Date().toISOString(),
      access_state:       'active',
    })
  // Unique constraint on job_id — ignore duplicate if treasure already exists.
  if (treasureErr && !treasureErr.message.includes('unique') && !treasureErr.message.includes('duplicate')) {
    throw new Error(`mark_ready_treasure_insert_failed: ${treasureErr.message}`)
  }
}

// ── markJobFailed ──────────────────────────────────────────────────────────
//
// Called by the generation pipeline on terminal failure. Does NOT
// automatically retry — retry is per-line and triggered by the customer
// or admin. Does NOT affect other jobs in the batch.

export async function markJobFailed(args: {
  jobId:          string
  recoveryStatus: string
}): Promise<void> {
  const { error } = await supabaseAdmin
    .from('creation_jobs')
    .update({
      status:          'failed',
      recovery_status: args.recoveryStatus,
      updated_at:      new Date().toISOString(),
    })
    .eq('id', args.jobId)
    .not('status', 'in', '("ready","canceled","refunded")')  // terminal states only
  if (error) throw new Error(`mark_failed_update_failed: ${error.message}`)
}

// ── recordTreasureReveal ───────────────────────────────────────────────────
//
// Records that the customer has revealed a treasure. Reveal state is
// separate from render state and billing. Does not trigger re-render.

export async function recordTreasureReveal(args: {
  treasureId: string
  ownerId:    string
}): Promise<void> {
  const { data: existing, error: readErr } = await supabaseAdmin
    .from('creation_treasures')
    .select('id, revealed_at, access_state')
    .eq('id', args.treasureId)
    .eq('owner_id', args.ownerId)
    .maybeSingle()
  if (readErr) throw new Error(`reveal_read_failed: ${readErr.message}`)
  if (!existing) throw new Error(`reveal_treasure_not_found: ${args.treasureId}`)
  if (existing.access_state !== 'active') {
    throw new Error(`reveal_treasure_not_active: ${existing.access_state}`)
  }
  if (existing.revealed_at) return  // already revealed — idempotent

  const { error: updErr } = await supabaseAdmin
    .from('creation_treasures')
    .update({ revealed_at: new Date().toISOString() })
    .eq('id', args.treasureId)
    .is('revealed_at', null)  // guard: only the first reveal wins
  if (updErr) throw new Error(`reveal_update_failed: ${updErr.message}`)
}

// ── getBatchSummary ────────────────────────────────────────────────────────
//
// Returns derived state for My Treasures — counts aggregated from real
// job rows, never invented.

export async function getBatchSummary(batchId: string, ownerId: string): Promise<BatchSummary | null> {
  const { data: batch, error: batchErr } = await supabaseAdmin
    .from('creation_batches')
    .select('*')
    .eq('id', batchId)
    .eq('owner_id', ownerId)
    .maybeSingle()
  if (batchErr) throw new Error(`batch_summary_read_failed: ${batchErr.message}`)
  if (!batch) return null

  const { data: jobs, error: jobsErr } = await supabaseAdmin
    .from('creation_jobs')
    .select(`
      id, order_line_id, status, output_ref, config_snapshot,
      creation_treasures(revealed_at, native_aspect_ratio)
    `)
    .eq('batch_id', batchId)
    .order('created_at', { ascending: true })
  if (jobsErr) throw new Error(`batch_summary_jobs_failed: ${jobsErr.message}`)

  const jobList = jobs ?? []
  const counts: BatchCounts = {
    total:           jobList.length,
    queued:          0,
    creating:        0,
    ready:           0,
    unrevealedReady: 0,
    failed:          0,
    canceled:        0,
  }

  const jobSummaries: BatchJobSummary[] = jobList.map((j: any) => {
    const snap = j.config_snapshot as any
    const treasure = Array.isArray(j.creation_treasures)
      ? j.creation_treasures[0]
      : j.creation_treasures

    const status = j.status as JobStatus
    if (status === 'queued') counts.queued++
    else if (status === 'creating' || status === 'retrying') counts.creating++
    else if (status === 'ready') {
      counts.ready++
      if (!treasure?.revealed_at) counts.unrevealedReady++
    }
    else if (status === 'failed') counts.failed++
    else if (status === 'canceled' || status === 'refunded') counts.canceled++

    return {
      jobId:        j.id,
      orderLineId:  j.order_line_id,
      cabinetId:    snap?.cabinetId ?? '',
      effectId:     snap?.effectId ?? '',
      variantId:    snap?.variantId ?? null,
      status,
      assetRef:     status === 'ready' ? (j.output_ref ?? null) : null,
      nativeAspect: treasure?.native_aspect_ratio ?? null,
      revealedAt:   treasure?.revealed_at ?? null,
    }
  })

  return {
    batch:  dbRowToBatch(batch),
    counts,
    jobs:   jobSummaries,
  }
}

// ── listActiveBatchesForOwner ──────────────────────────────────────────────
//
// Returns all batches with any non-terminal or unrevealed-ready jobs.
// Used by the floating creation indicator.

export async function listActiveBatchesForOwner(ownerId: string): Promise<BatchSummary[]> {
  const { data: batches, error } = await supabaseAdmin
    .from('creation_batches')
    .select('id')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
    .limit(10)
  if (error) throw new Error(`list_batches_failed: ${error.message}`)

  const summaries: BatchSummary[] = []
  for (const b of batches ?? []) {
    const summary = await getBatchSummary(b.id, ownerId)
    if (!summary) continue

    // Include if any non-terminal or unrevealed-ready items.
    const { counts } = summary
    const hasActivity =
      counts.queued > 0 ||
      counts.creating > 0 ||
      counts.unrevealedReady > 0 ||
      counts.failed > 0
    if (hasActivity) summaries.push(summary)
  }

  return summaries
}

// ── DB row translator ──────────────────────────────────────────────────────

function dbRowToBatch(row: any): CreationBatch {
  return {
    id:               row.id,
    orderId:          row.order_id,
    ownerId:          row.owner_id,
    submittedAt:      row.submitted_at ?? null,
    logicalJobIds:    row.logical_job_ids ?? [],
    notifyOnComplete: row.notify_on_complete ?? false,
    createdAt:        row.created_at,
  }
}
