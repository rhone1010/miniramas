'use client'

// app/my-treasures/TreasuresView.tsx
//
// My Treasures — batch progress panels + completed artwork grid.
//
// Displays every active batch (queued / creating / failed / unrevealed-ready)
// at the top, followed by the owner's completed and revealed works.
//
// Polling: active batches are polled every POLL_MS. Once all jobs are terminal
// and revealed, polling stops automatically.
//
// Reveal: each ready/unrevealed compartment has a Reveal button. On reveal,
// the door opens (CSS animation), the image is shown, and the state is
// persisted via POST /api/v1/creation-jobs/[jobId]/reveal.
//
// Reduced motion: the door-open animation respects prefers-reduced-motion.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { useEffect, useReducer, useRef, useCallback, useState } from 'react'
import './treasures.css'

interface JobSummary {
  jobId:        string
  orderLineId:  string
  cabinetId:    string
  effectId:     string
  variantId:    string | null
  status:       string
  assetRef:     string | null
  nativeAspect: string | null
  revealedAt:   string | null
}

interface BatchCounts {
  total:           number
  queued:          number
  creating:        number
  ready:           number
  unrevealedReady: number
  failed:          number
  canceled:        number
}

interface BatchSummary {
  batch:   { id: string; orderId: string; submittedAt: string | null }
  counts:  BatchCounts
  jobs:    JobSummary[]
}

type RevealState = 'hidden' | 'opening' | 'revealed'

const POLL_MS = 5000  // 5 seconds while batches are active

function statusLabel(status: string): string {
  switch (status) {
    case 'queued':   return 'Queued'
    case 'creating': return 'Creating'
    case 'retrying': return 'Retrying'
    case 'ready':    return 'Ready'
    case 'failed':   return 'Needs attention'
    case 'canceled': return 'Canceled'
    case 'refunded': return 'Refunded'
    default:         return status
  }
}

function cabinetLabel(cabinetId: string): string {
  switch (cabinetId) {
    case 'portraits': return 'Portrait'
    case 'pets':      return 'Pet Art'
    case 'action':    return 'Action Shot'
    default:          return cabinetId
  }
}

function hasActiveWork(counts: BatchCounts): boolean {
  return counts.queued > 0 || counts.creating > 0 || counts.unrevealedReady > 0 || counts.failed > 0
}

// ── JobCompartment ────────────────────────────────────────────────────────────

function JobCompartment({ job, onReveal }: { job: JobSummary; onReveal: (jobId: string) => void }) {
  const [revealState, setRevealState] = useState<RevealState>(
    job.revealedAt ? 'revealed' : 'hidden',
  )
  const [assetUrl, setAssetUrl]     = useState<string | null>(null)
  const [revealing, setRevealing]   = useState(false)

  // Build a signed download URL when revealed (or already revealed on mount).
  useEffect(() => {
    if (revealState !== 'revealed' || !job.assetRef) return
    // The asset is in the creation-results bucket (service-role managed).
    // The route below serves the asset with auth checks.
    setAssetUrl(`/api/v1/creation-results/${encodeURIComponent(job.jobId)}`)
  }, [revealState, job.assetRef, job.jobId])

  async function handleReveal() {
    if (revealing || revealState !== 'hidden') return
    setRevealing(true)
    try {
      const res = await fetch(`/api/v1/creation-jobs/${job.jobId}/reveal`, { method: 'POST' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setRevealState('opening')
      // Transition to revealed after the animation completes (300ms).
      setTimeout(() => setRevealState('revealed'), 350)
      onReveal(job.jobId)
    } catch (e) {
      console.error('[TreasuresView] reveal failed', job.jobId, e)
    } finally {
      setRevealing(false)
    }
  }

  const isReady   = job.status === 'ready'
  const isFailed  = job.status === 'failed'
  const isActive  = job.status === 'creating' || job.status === 'retrying'
  const isQueued  = job.status === 'queued'

  return (
    <article
      className={[
        'treasure-compartment',
        `treasure-compartment--${job.status}`,
        revealState === 'opening' ? 'treasure-compartment--opening' : '',
        revealState === 'revealed' ? 'treasure-compartment--revealed' : '',
      ].join(' ').trim()}
      aria-label={`${cabinetLabel(job.cabinetId)}: ${job.effectId} — ${statusLabel(job.status)}`}
    >
      {/* Door panel — shown until revealed */}
      {revealState !== 'revealed' && (
        <div className="treasure-door" aria-hidden={revealState === 'opening'}>
          <div className="treasure-door-panel treasure-door-panel--left" />
          <div className="treasure-door-panel treasure-door-panel--right" />
          <div className="treasure-door-content">
            {isActive && (
              <span className="treasure-gear" aria-label="Creating" role="img">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
              </span>
            )}
            {isQueued && <span className="treasure-state-label">Queued</span>}
            {isFailed && <span className="treasure-state-label treasure-state-label--failed">Needs attention</span>}
            {isReady && revealState === 'hidden' && (
              <button
                className="treasure-reveal-btn"
                onClick={handleReveal}
                disabled={revealing}
                aria-label={`Reveal ${cabinetLabel(job.cabinetId)}: ${job.effectId}`}
              >
                {revealing ? 'Opening…' : 'Reveal'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Revealed artwork */}
      {revealState === 'revealed' && assetUrl && (
        <div className="treasure-artwork">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={assetUrl}
            alt={`${cabinetLabel(job.cabinetId)}: ${job.effectId}`}
            className="treasure-artwork-img"
          />
          <div className="treasure-artwork-actions">
            <a href={assetUrl} download className="treasure-action-btn">Download</a>
          </div>
        </div>
      )}

      {/* Footer label */}
      <footer className="treasure-label">
        <span className="treasure-label-cabinet">{cabinetLabel(job.cabinetId)}</span>
        <span className="treasure-label-effect">{job.effectId}</span>
        {isFailed && (
          <a href="/support" className="treasure-label-help">Get help</a>
        )}
      </footer>
    </article>
  )
}

// ── BatchSection ──────────────────────────────────────────────────────────────

function BatchSection({ summary, onReveal }: { summary: BatchSummary; onReveal: (jobId: string) => void }) {
  const { batch, counts, jobs } = summary

  const headerText = [
    counts.ready   > 0 ? `${counts.ready} ready` : null,
    counts.creating > 0 ? `${counts.creating} creating` : null,
    counts.queued   > 0 ? `${counts.queued} queued` : null,
    counts.failed   > 0 ? `${counts.failed} needs attention` : null,
  ].filter(Boolean).join(' · ') || 'Complete'

  return (
    <section className="batch-section" aria-label={`Order batch — ${headerText}`}>
      <header className="batch-header">
        <h2 className="batch-header-title">Your new treasures</h2>
        <p className="batch-header-counts" aria-live="polite" aria-atomic="true">
          {headerText}
        </p>
      </header>
      <div className="batch-grid">
        {jobs.map(job => (
          <JobCompartment key={job.jobId} job={job} onReveal={onReveal} />
        ))}
      </div>
    </section>
  )
}

// ── Main view ─────────────────────────────────────────────────────────────────

export default function TreasuresView({ userId: _userId }: { userId: string }) {
  const [batches, setBatches]     = useState<BatchSummary[]>([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const pollRef                   = useRef<ReturnType<typeof setTimeout> | null>(null)

  const fetchBatches = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/creation-jobs', { cache: 'no-store' })
      if (res.status === 401) return  // redirect handled server-side
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const body = await res.json()
      setBatches(body.batches ?? [])
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Network error')
    } finally {
      setLoading(false)
    }
  }, [])

  // Polling: active batches re-fetch every POLL_MS.
  useEffect(() => {
    void fetchBatches()
  }, [fetchBatches])

  useEffect(() => {
    const hasActive = batches.some(b => hasActiveWork(b.counts))
    if (!hasActive) {
      if (pollRef.current) clearTimeout(pollRef.current)
      return
    }
    pollRef.current = setTimeout(() => void fetchBatches(), POLL_MS)
    return () => { if (pollRef.current) clearTimeout(pollRef.current) }
  }, [batches, fetchBatches])

  // When a job is revealed, optimistically update local state.
  const handleReveal = useCallback((jobId: string) => {
    setBatches(prev => prev.map(b => ({
      ...b,
      counts: {
        ...b.counts,
        unrevealedReady: Math.max(0, b.counts.unrevealedReady - 1),
      },
      jobs: b.jobs.map(j =>
        j.jobId === jobId
          ? { ...j, revealedAt: new Date().toISOString() }
          : j,
      ),
    })))
  }, [])

  if (loading) {
    return (
      <main className="treasures-page">
        <h1 className="treasures-page-title">My Treasures</h1>
        <p className="treasures-loading">Loading your treasures…</p>
      </main>
    )
  }

  if (error) {
    return (
      <main className="treasures-page">
        <h1 className="treasures-page-title">My Treasures</h1>
        <p className="treasures-error">Could not load treasures: {error}</p>
      </main>
    )
  }

  return (
    <main className="treasures-page">
      <h1 className="treasures-page-title">My Treasures</h1>

      {batches.length === 0 && (
        <p className="treasures-empty">
          Your creations will appear here once you place an order.{' '}
          <a href="/">Start creating</a>
        </p>
      )}

      {batches.map(summary => (
        <BatchSection
          key={summary.batch.id}
          summary={summary}
          onReveal={handleReveal}
        />
      ))}
    </main>
  )
}
