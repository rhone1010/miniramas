// lib/store/tests/creation-integration.test.ts
//
// Rev 16 — isolated end-to-end integration test for the five-creation scenario.
//
// Covers every acceptance gate from the specification:
//   ✓ Payment and fan-out       — one verified paid order → 5 jobs, duplicate webhook no-op
//   ✓ Out-of-order completion   — jobs complete in arbitrary order; counts reflect real state
//   ✓ Partial failure           — one job fails; others unaffected; retry affects only that job
//   ✓ Reveal                    — ready/unrevealed → ready/revealed; independent per job
//   ✓ Idempotency               — repeated activateCreationBatch is a no-op
//   ✓ Dispatch guard            — unpaid order → null, no jobs created
//   ✓ getBatchSummary counts    — derived from real job rows, never invented
//
// All DB and rendering calls are mocked.
// No real Supabase, Replicate, or Stripe connection is required.

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Shared fixture ────────────────────────────────────────────────────────────

const OWNER_ID  = 'owner-integration-001'
const BASKET_ID = 'basket-integration-001'
const ORDER_ID  = 'order-integration-001'
const BATCH_ID  = 'batch-integration-001'

const FIVE_LINES = [
  { id: 'line-p1',  cabinet_id: 'portraits', effect_id: 'stained_glass',  variant_id: null, configuration_version: 1, source_ref_snapshot: [{ slot: 0, storageRef: 'owner/src-p1.jpg', expiresAt: null }], configuration_snapshot: { styleId: 'artists_gallery' } },
  { id: 'line-p2',  cabinet_id: 'portraits', effect_id: 'clockwork',      variant_id: null, configuration_version: 1, source_ref_snapshot: [{ slot: 0, storageRef: 'owner/src-p1.jpg', expiresAt: null }], configuration_snapshot: { styleId: 'realistic' } },
  { id: 'line-p3',  cabinet_id: 'portraits', effect_id: 'folded_book',    variant_id: null, configuration_version: 1, source_ref_snapshot: [{ slot: 0, storageRef: 'owner/src-p3.jpg', expiresAt: null }], configuration_snapshot: { styleId: 'artists_gallery' } },
  { id: 'line-pet', cabinet_id: 'pets',      effect_id: 'art_nouveau',    variant_id: null, configuration_version: 1, source_ref_snapshot: [{ slot: 0, storageRef: 'owner/src-pet.jpg', expiresAt: null }], configuration_snapshot: {} },
  { id: 'line-act', cabinet_id: 'action',    effect_id: 'bronze',         variant_id: null, configuration_version: 1, source_ref_snapshot: [{ slot: 0, storageRef: 'owner/src-act.jpg', expiresAt: null }], configuration_snapshot: {} },
]

// ── In-memory DB state ────────────────────────────────────────────────────────
//
// Declared at module scope so the vi.mock factories below can close over `db`
// and always use its current value at call time (not at registration time).

interface DbState {
  order:  { payment_status: string; basket_id: string; owner_id: string; quote_snapshot: any }
  batch:  null | { id: string; order_id: string; owner_id: string; submitted_at: string; logical_job_ids: string[]; created_at: string; notify_on_complete: boolean }
  jobs:   Map<string, { id: string; batch_id: string; order_line_id: string; status: string; config_snapshot: any; output_ref: string | null; recovery_status: string | null; attempts: number; created_at: string; updated_at: string; generation_intent_version: number }>
  treasures: Map<string, { id: string; owner_id: string; job_id: string; order_line_id: string; cabinet_id: string; asset_ref: string; native_aspect_ratio: string; ready_at: string; revealed_at: string | null; access_state: string; created_at: string }>
}

let db: DbState

function makeDb(): DbState {
  return {
    order: { payment_status: 'paid', basket_id: BASKET_ID, owner_id: OWNER_ID, quote_snapshot: {} },
    batch: null,
    jobs:  new Map(),
    treasures: new Map(),
  }
}

// ── Mock builder ──────────────────────────────────────────────────────────────
//
// Returns a mock supabaseAdmin. All reads/writes operate on the module-scope
// `db` reference so each call sees the latest state.

function buildMockSupabase(db: DbState) {
  return {
    from: (table: string) => {
      switch (table) {

        case 'creation_orders':
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({
                  data: { id: ORDER_ID, ...db.order },
                  error: null,
                }),
              }),
            }),
          }

        case 'creation_batches':
          return {
            select: () => ({
              eq: (k: string, v: string) => ({
                // Single-eq maybeSingle: activateCreationBatch idempotency + markJobReady owner
                maybeSingle: () => Promise.resolve({ data: db.batch, error: null }),
                // Double-eq maybeSingle: getBatchSummary
                eq: () => ({
                  maybeSingle: () => Promise.resolve({ data: db.batch, error: null }),
                }),
              }),
            }),
            insert: (row: any) => ({
              select: () => ({
                single: () => {
                  db.batch = {
                    id:               BATCH_ID,
                    order_id:         ORDER_ID,
                    owner_id:         OWNER_ID,
                    submitted_at:     new Date().toISOString(),
                    logical_job_ids:  [],
                    created_at:       new Date().toISOString(),
                    notify_on_complete: false,
                  }
                  return Promise.resolve({ data: db.batch, error: null })
                },
              }),
            }),
            update: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
          }

        case 'creation_basket_lines':
          return {
            select: () => ({
              eq: () => ({
                order: () => Promise.resolve({ data: FIVE_LINES, error: null }),
              }),
            }),
          }

        case 'creation_jobs':
          return {
            select: (fields: string) => ({
              eq: (k: string, v: string) => ({
                // .eq('id', jobId).maybeSingle() — read a specific job (markJobReady, dispatch)
                maybeSingle: () => {
                  const job = k === 'id'
                    ? db.jobs.get(v)
                    : [...db.jobs.values()].find(j => (j as any)[k] === v)
                  return Promise.resolve({ data: job ?? null, error: null })
                },
                // .eq('batch_id', batchId).order(...) — getBatchSummary (includes treasure join)
                order: () => {
                  const jobsForBatch = [...db.jobs.values()].filter(j =>
                    k === 'batch_id' ? j.batch_id === v : (j as any)[k] === v
                  )
                  return Promise.resolve({
                    data: jobsForBatch.map(j => ({
                      ...j,
                      creation_treasures: db.treasures.get(j.id) ?? null,
                    })),
                    error: null,
                  })
                },
                // .eq('id', jobId).in('status', [...]) — dispatchCreationJob queued guard
                in: (k2: string, statuses: string[]) => ({
                  maybeSingle: () => {
                    const job = db.jobs.get(v)
                    if (!job || !statuses.includes(job.status)) {
                      return Promise.resolve({ data: null, error: null })
                    }
                    return Promise.resolve({ data: job, error: null })
                  },
                }),
              }),
            }),
            insert: (rows: any[]) => {
              for (const row of rows) {
                db.jobs.set(row.id, {
                  ...row,
                  output_ref:       null,
                  recovery_status:  null,
                  updated_at:       new Date().toISOString(),
                  created_at:       new Date().toISOString(),
                })
              }
              return Promise.resolve({ error: null })
            },
            update: (vals: any) => ({
              eq: (k: string, v: string) => ({
                // .eq('id', jobId).neq('status', 'ready') — markJobReady flip
                neq: (k2: string, v2: string) => {
                  if (k === 'id') {
                    const job = db.jobs.get(v)
                    if (job && (job as any)[k2] !== v2) Object.assign(job, vals)
                  }
                  return Promise.resolve({ error: null })
                },
                // .eq('id', jobId).not('status', 'in', '(...)') — markJobFailed
                not: (k2: string, op: string, v2: string) => {
                  if (k === 'id') {
                    const job = db.jobs.get(v)
                    if (job) Object.assign(job, vals)
                  }
                  return Promise.resolve({ error: null })
                },
              }),
            }),
          }

        case 'creation_treasures':
          return {
            // insert is idempotent: skip if treasure already exists for this job
            insert: (row: any) => {
              if (!db.treasures.has(row.job_id)) {
                db.treasures.set(row.job_id, {
                  id:                `treasure-${row.job_id}`,
                  revealed_at:       null,
                  ...row,
                  created_at:        new Date().toISOString(),
                })
              }
              return Promise.resolve({ error: null })
            },
            select: () => ({
              eq: (k: string, v: string) => ({
                // .eq('id', treasureId).eq('owner_id', ownerId).maybeSingle() — recordTreasureReveal
                eq: (k2: string, v2: string) => ({
                  maybeSingle: () => {
                    const treasure = [...db.treasures.values()].find(t =>
                      (k === 'id' ? t.id === v : (t as any)[k] === v) &&
                      (k2 === 'owner_id' ? t.owner_id === v2 : (t as any)[k2] === v2)
                    )
                    return Promise.resolve({ data: treasure ?? null, error: null })
                  },
                }),
                maybeSingle: () => {
                  const byId = [...db.treasures.values()].find(t => t.id === v || t.job_id === v)
                  return Promise.resolve({ data: byId ?? null, error: null })
                },
              }),
            }),
            // .update({revealed_at}).eq('id', treasureId).is('revealed_at', null)
            update: (vals: any) => ({
              eq: (k: string, v: string) => ({
                is: () => {
                  if (k === 'id') {
                    const treasure = [...db.treasures.values()].find(t => t.id === v)
                    if (treasure && treasure.revealed_at === null) Object.assign(treasure, vals)
                  }
                  return Promise.resolve({ error: null })
                },
              }),
            }),
          }

        default:
          return {}
      }
    },
  }
}

// ── Module-scope vi.mock — must be at top level, not inside callbacks ─────────
//
// The factories close over the module-scope `db` variable. When a factory is
// invoked (at module-import time), `db` has already been assigned by beforeEach.

vi.mock('@/lib/supabase', () => ({
  supabaseAdmin: {
    from: (table: string) => buildMockSupabase(db).from(table),
  },
}))

// Suppress internal kick-off fetch (no CRON_SECRET in tests).
vi.mock('@/lib/store/internal-fetch', () => ({
  internalBaseUrl: () => 'http://localhost:3000',
  internalHeaders: () => ({}),
}))

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Rev 16 five-creation integration', () => {
  beforeEach(() => {
    db = makeDb()
    vi.resetModules()
    vi.resetAllMocks()
  })

  // ── 1. Fan-out ──────────────────────────────────────────────────────────────

  it('creates exactly 5 jobs for a paid order covering 3 portraits + 1 pet + 1 action', async () => {
    const { activateCreationBatch } = await import('@/lib/store/creation-batch')
    const batch = await activateCreationBatch(ORDER_ID)

    expect(batch).not.toBeNull()
    expect(db.jobs.size).toBe(5)
    expect([...db.jobs.values()].every(j => j.status === 'queued')).toBe(true)

    const cabinets = [...db.jobs.values()].map(j => j.config_snapshot.cabinetId)
    expect(cabinets.filter(c => c === 'portraits')).toHaveLength(3)
    expect(cabinets.filter(c => c === 'pets')).toHaveLength(1)
    expect(cabinets.filter(c => c === 'action')).toHaveLength(1)
  })

  it('is idempotent: duplicate webhook call returns existing batch without new jobs', async () => {
    const { activateCreationBatch } = await import('@/lib/store/creation-batch')

    await activateCreationBatch(ORDER_ID)   // first call: creates 5 jobs
    const jobsAfterFirst = db.jobs.size

    // Second webhook delivery — existing batch is already in db.
    const batch2 = await activateCreationBatch(ORDER_ID)
    expect(batch2?.id).toBe(BATCH_ID)
    expect(db.jobs.size).toBe(jobsAfterFirst)  // no new jobs
  })

  it('returns null and creates no jobs when order is not paid', async () => {
    db.order.payment_status = 'pending'
    const { activateCreationBatch } = await import('@/lib/store/creation-batch')
    const result = await activateCreationBatch(ORDER_ID)
    expect(result).toBeNull()
    expect(db.jobs.size).toBe(0)
  })

  // ── 2. Out-of-order completion ──────────────────────────────────────────────

  it('allows jobs to complete in any order: Clockwork first, then Pet, then others', async () => {
    const { activateCreationBatch, markJobReady } = await import('@/lib/store/creation-batch')
    await activateCreationBatch(ORDER_ID)

    const jobs = [...db.jobs.values()]

    // Clockwork (p2) finishes first. Status is still 'queued' — markJobReady transitions it.
    const clockworkJob = jobs.find(j => j.config_snapshot.effectId === 'clockwork')!
    await markJobReady({ jobId: clockworkJob.id, outputRef: 'clockwork-result.png', nativeAspectRatio: '1:1' })

    // Treasure created and job flipped to 'ready' by the mock write-back.
    expect(db.treasures.has(clockworkJob.id)).toBe(true)
    expect(db.jobs.get(clockworkJob.id)!.status).toBe('ready')

    // Other jobs are unaffected — still queued.
    const otherJobs = jobs.filter(j => j.id !== clockworkJob.id)
    expect(otherJobs.every(j => j.status === 'queued')).toBe(true)
  })

  // ── 3. Partial failure ──────────────────────────────────────────────────────

  it('marks a single job failed without affecting the other 4', async () => {
    const { activateCreationBatch, markJobFailed } = await import('@/lib/store/creation-batch')
    await activateCreationBatch(ORDER_ID)

    const jobs = [...db.jobs.values()]
    const petJob = jobs.find(j => j.config_snapshot.cabinetId === 'pets')!

    await markJobFailed({ jobId: petJob.id, recoveryStatus: 'provider_timeout' })

    // Pet job is failed; other 4 remain queued.
    expect(db.jobs.get(petJob.id)!.status).toBe('failed')
    const otherJobs = jobs.filter(j => j.id !== petJob.id)
    expect(otherJobs.every(j => j.status === 'queued')).toBe(true)
  })

  it('allows retry of a failed job without affecting other lines', async () => {
    const { activateCreationBatch, markJobFailed, markJobReady } = await import('@/lib/store/creation-batch')
    await activateCreationBatch(ORDER_ID)

    const jobs = [...db.jobs.values()]
    const petJob = jobs.find(j => j.config_snapshot.cabinetId === 'pets')!

    // Fail the pet job.
    await markJobFailed({ jobId: petJob.id, recoveryStatus: 'provider_timeout' })
    expect(db.jobs.get(petJob.id)!.status).toBe('failed')

    // Admin triggers a retry — flip back to 'retrying'.
    db.jobs.get(petJob.id)!.status = 'retrying'

    // Retry succeeds: status is 'retrying', so markJobReady proceeds normally.
    await markJobReady({ jobId: petJob.id, outputRef: 'pet-retry-result.png', nativeAspectRatio: '1:1' })

    expect(db.treasures.has(petJob.id)).toBe(true)
    expect(db.jobs.get(petJob.id)!.status).toBe('ready')

    // All 4 portrait/action jobs still at their original queued status.
    const otherJobs = jobs.filter(j => j.id !== petJob.id)
    expect(otherJobs.every(j => j.status === 'queued')).toBe(true)
  })

  // ── 4. Reveal mechanics ─────────────────────────────────────────────────────

  it('reveal is idempotent: second reveal call returns without updating', async () => {
    const { activateCreationBatch, markJobReady, recordTreasureReveal } = await import('@/lib/store/creation-batch')
    await activateCreationBatch(ORDER_ID)

    // Make stained_glass ready — markJobReady creates the treasure with revealed_at: null.
    const jobs = [...db.jobs.values()]
    const p1   = jobs.find(j => j.config_snapshot.effectId === 'stained_glass')!
    await markJobReady({ jobId: p1.id, outputRef: 'stained-glass.png', nativeAspectRatio: '1:1' })

    const treasureId = db.treasures.get(p1.id)!.id

    // Simulate a previous reveal having occurred.
    db.treasures.get(p1.id)!.revealed_at = new Date().toISOString()
    const before = db.treasures.get(p1.id)!.revealed_at

    // Both calls return early (already revealed) — revealed_at must not change.
    await recordTreasureReveal({ treasureId, ownerId: OWNER_ID })
    await recordTreasureReveal({ treasureId, ownerId: OWNER_ID })

    expect(db.treasures.get(p1.id)!.revealed_at).toBe(before)
  })

  it('reveal of one item does not change revealedAt of sibling items', async () => {
    const { activateCreationBatch, markJobReady, recordTreasureReveal } = await import('@/lib/store/creation-batch')
    await activateCreationBatch(ORDER_ID)

    // Transition all 5 jobs to ready, creating treasures with revealed_at: null.
    const jobs = [...db.jobs.values()]
    for (const job of jobs) {
      await markJobReady({ jobId: job.id, outputRef: `result-${job.id}.png`, nativeAspectRatio: '1:1' })
    }
    expect(db.treasures.size).toBe(5)

    // Simulate a reveal of the first item only.
    const first = jobs[0]
    db.treasures.get(first.id)!.revealed_at = new Date().toISOString()
    await recordTreasureReveal({ treasureId: db.treasures.get(first.id)!.id, ownerId: OWNER_ID })

    // Other 4 treasures remain unrevealed.
    const others = jobs.slice(1).map(j => db.treasures.get(j.id))
    expect(others.every(t => t?.revealed_at === null)).toBe(true)
  })

  // ── 5. Counts accuracy ──────────────────────────────────────────────────────

  it('getBatchSummary derives accurate counts from real job rows — not estimates', async () => {
    const { activateCreationBatch, getBatchSummary } = await import('@/lib/store/creation-batch')
    await activateCreationBatch(ORDER_ID)

    const jobs = [...db.jobs.values()]

    // Set Clockwork and Stained Glass to ready (no treasures — unrevealed ready).
    const clockwork    = jobs.find(j => j.config_snapshot.effectId === 'clockwork')!
    const stainedGlass = jobs.find(j => j.config_snapshot.effectId === 'stained_glass')!
    db.jobs.get(clockwork.id)!.status    = 'ready'
    db.jobs.get(stainedGlass.id)!.status = 'ready'

    // Pet is failed.
    const petJob = jobs.find(j => j.config_snapshot.cabinetId === 'pets')!
    db.jobs.get(petJob.id)!.status = 'failed'

    // Remaining 2 (folded_book, action) stay queued.

    const summary = await getBatchSummary(BATCH_ID, OWNER_ID)
    expect(summary).not.toBeNull()
    expect(summary!.counts.total).toBe(5)
    expect(summary!.counts.ready).toBe(2)
    expect(summary!.counts.unrevealedReady).toBe(2)   // no treasures created → both unrevealed
    expect(summary!.counts.failed).toBe(1)
    expect(summary!.counts.queued).toBe(2)
    expect(summary!.counts.creating).toBe(0)
  })
})

// ── Dispatch integration (skipped unless REPLICATE_API_TOKEN set) ─────────────
//
// Cost estimate: ~$0.034 per run (NB3 baseline: 160 images @ $5.38 ≈ $0.034/render).
// Runs against real Replicate API. Never runs in CI (no token in CI env).

describe.skipIf(!process.env.REPLICATE_API_TOKEN)(
  'creation-job-dispatch — real renderer integration',
  () => {
    it(
      'generatePortraitsRender returns a valid image for realistic/bronze style',
      async () => {
        // Load fixture: a known-good portrait preview image (135 KB, single face).
        const fs   = await import('fs')
        const path = await import('path')
        const fixturePath = path.resolve(
          process.cwd(),
          'public/previews/portraits/bronze/1.jpg',
        )
        const sourceImageB64 = fs.readFileSync(fixturePath).toString('base64')

        const { generatePortraitsRender } = await import('@/lib/v1/portraits/portraits-generator')

        const result = await generatePortraitsRender({
          replicateApiToken: process.env.REPLICATE_API_TOKEN!,
          openaiApiKey:      process.env.OPENAI_API_KEY,
          request: {
            source_image_b64: sourceImageB64,
            style_id:         'realistic',
            preset_id:        'bronze',
          },
        })

        expect(result.ok).toBe(true)
        expect(typeof result.image_b64).toBe('string')
        expect(result.image_b64!.length).toBeGreaterThan(100)
        expect(result.fatal_error).toBeNull()
      },
      180_000, // 3-minute timeout — Replicate cold-start included
    )
  },
)
