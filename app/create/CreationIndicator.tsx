'use client'

// app/create/CreationIndicator.tsx
//
// Floating creation indicator — compact gear icon with active-job count.
// Renders across all pages while the user has active creation jobs.
// Clicking navigates to /my-treasures.
//
// Polls GET /api/v1/creation-jobs every POLL_MS. Hides itself when there
// are no active jobs (queued + creating + unrevealed-ready = 0).
//
// Usage: drop into any client layout or page boundary:
//   import CreationIndicator from '@/app/create/CreationIndicator'
//   <CreationIndicator />
//
// The component is self-contained: it creates its own polling loop and
// handles auth errors silently (renders nothing if the user is not logged in).
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import './create.css'

interface BatchCounts {
  queued:          number
  creating:        number
  unrevealedReady: number
}

const POLL_MS = 10_000  // 10 s — less aggressive than My Treasures (5 s)

export default function CreationIndicator() {
  const [activeCount, setActiveCount] = useState(0)
  const [visible, setVisible] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/creation-jobs')
      if (res.status === 401) {
        setVisible(false)
        return
      }
      if (!res.ok) return

      const { batches }: { batches: { counts: BatchCounts }[] } = await res.json()

      const total = batches.reduce((sum, b) => {
        return sum + b.counts.queued + b.counts.creating + b.counts.unrevealedReady
      }, 0)

      setActiveCount(total)
      setVisible(total > 0)
    } catch { /* network error — keep last state */ }
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, POLL_MS)
    return () => clearInterval(id)
  }, [refresh])

  if (!visible) return null

  return (
    <Link
      href="/my-treasures"
      className="creation-indicator"
      aria-label={`${activeCount} creation${activeCount === 1 ? '' : 's'} in progress — view My Treasures`}
    >
      <span className="creation-indicator__gear" aria-hidden="true">⚙</span>
      <span className="creation-indicator__count">{activeCount}</span>
      <span className="creation-indicator__label">
        {activeCount === 1 ? 'creating' : 'creating'}
      </span>
    </Link>
  )
}
