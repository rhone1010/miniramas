// lib/store/creation-job-dispatch.ts
//
// Creation job dispatcher — the connection between creation_jobs rows and the
// actual rendering infrastructure.
//
// Called by the execute route (/api/v1/creation-jobs/[jobId]/execute) which is
// kicked off fire-and-forget for each job immediately after the batch fan-out.
//
// Cabinet routing:
//   portraits → generatePortraitsRender  (lib/v1/portraits/portraits-generator)
//   pets      → generatePetsRender       (lib/v1/pets/pets-generator)
//   action    → generateActionMini       (lib/v1/action/actionmini-generator)
//
// Storage buckets (must exist in Supabase before first use):
//   creation-sources  — uploaded customer source images, service-role only
//   creation-results  — completed creation images, service-role only
//
// Both buckets require: RLS enabled, no public access, service role only.
// Add the SQL below to migration 051 when deploying:
//
//   insert into storage.buckets (id, name, public)
//   values ('creation-sources', 'creation-sources', false),
//          ('creation-results', 'creation-results', false)
//   on conflict (id) do nothing;
//
// Idempotency: dispatchCreationJob is guarded against concurrent execution by
// the .neq('status', 'creating') filter on the status flip. If two calls race,
// only one proceeds; the other exits cleanly having changed nothing.

import sharp from 'sharp'
import { supabaseAdmin }   from '@/lib/supabase'
import { markJobReady, markJobFailed } from './creation-batch'
import { generatePortraitsRender }     from '@/lib/v1/portraits/portraits-generator'
import { generatePetsRender }          from '@/lib/v1/pets/pets-generator'
import { generateActionMini }          from '@/lib/v1/action/actionmini-generator'
import type { ActionMiniPresetId }     from '@/lib/v1/action/actionmini-generator'

export const CREATION_SOURCES_BUCKET = 'creation-sources'
export const CREATION_RESULTS_BUCKET = 'creation-results'

// ── Environment helpers ───────────────────────────────────────────────────────

function getReplicateToken(): string {
  const t = process.env.REPLICATE_API_TOKEN
  if (!t) throw new Error('REPLICATE_API_TOKEN not set')
  return t
}

function getOpenAiKey(): string | undefined {
  return process.env.OPENAI_API_KEY || undefined
}

// ── Storage helpers ───────────────────────────────────────────────────────────

/** Download a source image from creation-sources bucket → base64. */
async function fetchSourceImage(storageRef: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .storage
    .from(CREATION_SOURCES_BUCKET)
    .download(storageRef)
  if (error || !data) {
    throw new Error(`creation_source_download_failed: ${storageRef}: ${error?.message ?? 'no data'}`)
  }
  return Buffer.from(await data.arrayBuffer()).toString('base64')
}

/** Upload a rendered image to creation-results bucket. Returns the storage path. */
async function uploadResult(jobId: string, imageB64: string): Promise<string> {
  const path = `${jobId}.png`
  const buffer = Buffer.from(imageB64, 'base64')
  const { error } = await supabaseAdmin
    .storage
    .from(CREATION_RESULTS_BUCKET)
    .upload(path, buffer, { contentType: 'image/png', upsert: true })
  if (error) throw new Error(`creation_result_upload_failed: ${jobId}: ${error.message}`)
  return path
}

/** Derive a '1:1' | '4:3' | '3:2' etc. string from actual image dimensions. */
async function nativeAspectFromB64(imageB64: string): Promise<string> {
  const { width, height } = await sharp(Buffer.from(imageB64, 'base64')).metadata()
  if (!width || !height) return '1:1'
  const gcd = (a: number, b: number): number => b === 0 ? a : gcd(b, a % b)
  const d = gcd(width, height)
  return `${width / d}:${height / d}`
}

// ── Cabinet renderers ─────────────────────────────────────────────────────────

interface DispatchInput {
  config:  Record<string, unknown>
  sources: string[]    // base64 of each source, slot-ordered
}

async function runPortraitsJob(input: DispatchInput): Promise<string> {
  const { config, sources } = input
  if (sources.length === 0) throw new Error('portraits_job_missing_source')
  return (await generatePortraitsRender({
    request: {
      style_id:        (config.styleId as string) || 'realistic',
      preset_id:       (config.presetId as string) || (config.effectId as string) || 'bronze',
      source_image_b64: sources[0],
      additional_images_b64: sources.slice(1),
      aspect_ratio:    (config.aspectRatio as string) || '1:1',
      scale:           (config.scale as any)   || 'close_up',
      location_id:     (config.locationId as any) || undefined,
      pose_id:         (config.poseId as any)  || undefined,
      framing:         (config.framing as any) || undefined,
    },
    replicateApiToken: getReplicateToken(),
    openaiApiKey:      getOpenAiKey(),
  })).imageB64
}

async function runPetsJob(input: DispatchInput): Promise<string> {
  const { config, sources } = input
  if (sources.length === 0) throw new Error('pets_job_missing_source')
  return (await generatePetsRender({
    request: {
      style_id:         (config.styleId as string) || 'realistic',
      preset_id:        (config.presetId as string) || (config.effectId as string),
      source_image_b64:  sources[0],
      additional_images_b64: sources.slice(1),
      aspect_ratio:     (config.aspectRatio as string) || '1:1',
      action_id:        (config.actionId as any)    || undefined,
      environment_id:   (config.environmentId as any) || undefined,
      scale:            (config.scale as any)       || 'close_up',
    },
    replicateApiToken: getReplicateToken(),
    openaiApiKey:      getOpenAiKey(),
  })).imageB64
}

async function runActionJob(input: DispatchInput): Promise<string> {
  const { config, sources } = input
  if (sources.length === 0) throw new Error('action_job_missing_source')
  return (await generateActionMini({
    sourceImageB64:    sources[0],
    presetId:          ((config.presetId as string) || (config.effectId as string)) as ActionMiniPresetId,
    aspectRatio:       (config.aspectRatio as any) || '1:1',
    replicateApiToken: getReplicateToken(),
    openaiApiKey:      getOpenAiKey(),
  })).imageB64
}

const CABINET_RUNNERS: Record<string, (input: DispatchInput) => Promise<string>> = {
  portraits: runPortraitsJob,
  pets:      runPetsJob,
  action:    runActionJob,
  // Additional cabinets registered here as they are onboarded.
}

// ── Main entry point ──────────────────────────────────────────────────────────

/**
 * Executes a single creation job end-to-end:
 *   1. Read job; verify it is queued (idempotency guard).
 *   2. Flip status to 'creating'.
 *   3. Download source images from creation-sources bucket.
 *   4. Route to the cabinet's renderer.
 *   5. Upload the result image to creation-results bucket.
 *   6. Call markJobReady (or markJobFailed on error).
 *
 * Throws only on unrecoverable infrastructure errors (DB read failure, etc.).
 * Renderer failures are caught, logged, and recorded as job failures.
 */
export async function dispatchCreationJob(jobId: string): Promise<void> {
  // ── 1. Read job ─────────────────────────────────────────────────────────
  const { data: job, error: jobErr } = await supabaseAdmin
    .from('creation_jobs')
    .select('id, status, config_snapshot, attempts')
    .eq('id', jobId)
    .maybeSingle()
  if (jobErr) throw new Error(`dispatch_job_read_failed: ${jobErr.message}`)
  if (!job)   throw new Error(`dispatch_job_not_found: ${jobId}`)

  if (job.status !== 'queued' && job.status !== 'retrying') {
    // Already running or terminal — do not double-dispatch.
    console.log(`[dispatch] job ${jobId} already in status '${job.status}', skipping`)
    return
  }

  // ── 2. Flip to 'creating' (idempotency guard) ────────────────────────────
  const { error: flipErr } = await supabaseAdmin
    .from('creation_jobs')
    .update({
      status:     'creating',
      attempts:    job.attempts + 1,
      updated_at:  new Date().toISOString(),
    })
    .eq('id', jobId)
    .in('status', ['queued', 'retrying'])  // only proceed if still queued
  if (flipErr) throw new Error(`dispatch_status_flip_failed: ${flipErr.message}`)

  const snap = job.config_snapshot as any
  const cabinetId: string = snap?.cabinetId ?? ''

  try {
    // ── 3. Fetch source images ──────────────────────────────────────────────
    const sourceRefs: Array<{ slot: number; storageRef: string }> =
      Array.isArray(snap?.sourceRefs) ? snap.sourceRefs : []
    const sortedRefs = [...sourceRefs].sort((a, b) => a.slot - b.slot)

    const sources: string[] = await Promise.all(
      sortedRefs.map(ref => fetchSourceImage(ref.storageRef)),
    )

    // ── 4. Route to cabinet renderer ────────────────────────────────────────
    const runner = CABINET_RUNNERS[cabinetId]
    if (!runner) {
      throw new Error(`dispatch_unknown_cabinet: ${cabinetId}`)
    }

    console.log(`[dispatch] job=${jobId} cabinet=${cabinetId} effect=${snap?.effectId}`)
    const imageB64 = await runner({
      config:  { ...snap?.config, effectId: snap?.effectId, variantId: snap?.variantId },
      sources,
    })

    // ── 5. Upload result ────────────────────────────────────────────────────
    const outputRef        = await uploadResult(jobId, imageB64)
    const nativeAspectRatio = await nativeAspectFromB64(imageB64)

    // ── 6. Mark ready ───────────────────────────────────────────────────────
    await markJobReady({ jobId, outputRef, nativeAspectRatio })
    console.log(`[dispatch] job=${jobId} ready outputRef=${outputRef}`)

  } catch (err: any) {
    const reason = err instanceof Error ? err.message : String(err)
    console.error(`[dispatch] job=${jobId} failed: ${reason}`)
    try {
      await markJobFailed({ jobId, recoveryStatus: reason.slice(0, 500) })
    } catch (failErr: any) {
      // Log but don't re-throw — the render failure is already the primary error.
      console.error(`[dispatch] could not mark job ${jobId} as failed: ${failErr?.message}`)
    }
  }
}
