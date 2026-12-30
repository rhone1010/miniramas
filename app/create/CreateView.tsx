'use client'

// app/create/CreateView.tsx
//
// Mixed-cabinet creation basket — full client UI.
//
// Four integrated pieces:
//   1. Cabinet rail         — tab strip (Portraits / Pets / Action Shot)
//   2. Effect grid          — selectable effect cards per cabinet
//   3. Customization drawer — source image upload + "Add to Basket" action
//   4. Basket sidebar       — line items, tier cue, quote totals, checkout
//
// State machine:
//   basket created on first add-to-basket attempt (lazy; avoids empty baskets)
//   customizing = null       → no drawer
//   customizing = EffectDef  → drawer open for that effect
//
// API surface used:
//   POST /api/v1/creation-basket                            → create basket
//   POST /api/v1/creation-sources                           → upload source image
//   POST /api/v1/creation-basket/[basketId]/lines           → add line
//   DELETE /api/v1/creation-basket/[basketId]/lines (body)  → remove line
//   GET  /api/v1/creation-basket/[basketId]                 → refresh quote
//   POST /api/v1/creation-basket/[basketId]/checkout        → Stripe session
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { useState, useEffect, useRef, useCallback } from 'react'
import Image from 'next/image'
import {
  CABINET_LABELS,
  CABINET_DESCRIPTIONS,
  CABINET_ORDER,
  effectsForCabinet,
  type CabinetId,
  type EffectDef,
} from '@/lib/store/creation-catalog'
import type { CreationBasket, CreationQuote } from '@/lib/store/creation-types'
import './create.css'

interface Props {
  digitalSkuId: string
}

type LineView = {
  id:         string
  cabinetId:  string
  effectId:   string
  label:      string
  previewSrc: string
  netMinor:   number | null
}

type Totals = {
  subtotalMinor:      number
  savingsMinor:       number
  totalMinor:         number
  discountBasisPoints: number
}

// Next tier thresholds: 2 lines = 5%, 3–4 lines = 10%, 5+ lines = 15%
const TIER_STEPS = [
  { min: 2, bps: 500 },
  { min: 3, bps: 1000 },
  { min: 5, bps: 1500 },
]

function formatCents(minor: number): string {
  return `$${(minor / 100).toFixed(2)}`
}

function nextTierText(lineCount: number): string | null {
  const next = TIER_STEPS.find(t => t.min > lineCount)
  if (!next) return null
  const need = next.min - lineCount
  return `Add ${need} more to unlock ${next.bps / 100}% off`
}

export default function CreateView({ digitalSkuId }: Props) {
  const [activeCabinet, setActiveCabinet] = useState<CabinetId>('portraits')
  const [customizing, setCustomizing] = useState<EffectDef | null>(null)
  const [basketId, setBasketId] = useState<string | null>(null)
  const [lines, setLines] = useState<LineView[]>([])
  const [totals, setTotals] = useState<Totals | null>(null)
  const [busy, setBusy] = useState(false)
  const [checkingOut, setCheckingOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Source upload state (per-open of the drawer)
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null)
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'done' | 'error'>('idle')
  const [storageRef, setStorageRef] = useState<string | null>(null)
  const [sourceExpiresAt, setSourceExpiresAt] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Clear source state when drawer closes
  useEffect(() => {
    if (!customizing) {
      setSourceFile(null)
      setSourcePreviewUrl(null)
      setUploadState('idle')
      setStorageRef(null)
      setSourceExpiresAt(null)
    }
  }, [customizing])

  // Revoke object URL on unmount / change
  useEffect(() => {
    return () => {
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl)
    }
  }, [sourcePreviewUrl])

  // ── Effect counts per cabinet (badge) ──────────────────────────────────
  function countForCabinet(cabinetId: CabinetId): number {
    return lines.filter(l => l.cabinetId === cabinetId).length
  }

  // ── Effect already in basket? ───────────────────────────────────────────
  function isInBasket(effectId: string, cabinetId: string): boolean {
    return lines.some(l => l.effectId === effectId && l.cabinetId === cabinetId)
  }

  // ── Refresh basket quote ────────────────────────────────────────────────
  const refreshQuote = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/v1/creation-basket/${id}`)
      if (!res.ok) return
      const { basket }: { basket: CreationBasket } = await res.json()
      if (basket.quote) {
        setTotals({
          subtotalMinor:       basket.quote.subtotalMinor,
          savingsMinor:        basket.quote.savingsMinor,
          totalMinor:          basket.quote.totalMinor,
          discountBasisPoints: basket.quote.discountBasisPoints,
        })
      }
    } catch { /* non-fatal */ }
  }, [])

  // ── Handle file selection ───────────────────────────────────────────────
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null
    if (!file) return
    setSourceFile(file)
    if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl)
    setSourcePreviewUrl(URL.createObjectURL(file))
    setUploadState('idle')
    setStorageRef(null)
  }

  // ── Upload source image ─────────────────────────────────────────────────
  async function uploadSource(): Promise<string | null> {
    if (!sourceFile) return null
    if (storageRef) return storageRef   // already uploaded

    setUploadState('uploading')
    try {
      const b64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const result = reader.result as string
          // Strip the data:...;base64, prefix
          resolve(result.split(',')[1] ?? '')
        }
        reader.onerror = reject
        reader.readAsDataURL(sourceFile)
      })

      const res = await fetch('/api/v1/creation-sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageB64: b64 }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? `upload_failed:${res.status}`)
      }

      const { storageRef: ref, expiresAt } = await res.json()
      setStorageRef(ref)
      setSourceExpiresAt(expiresAt ?? null)
      setUploadState('done')
      return ref
    } catch (e) {
      setUploadState('error')
      return null
    }
  }

  // ── Ensure basket exists ────────────────────────────────────────────────
  async function ensureBasket(): Promise<string | null> {
    if (basketId) return basketId
    try {
      const res = await fetch('/api/v1/creation-basket', { method: 'POST' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Failed to create basket')
        return null
      }
      const { basketId: id } = await res.json()
      setBasketId(id)
      return id
    } catch {
      setError('Network error — please try again')
      return null
    }
  }

  // ── Add to basket ───────────────────────────────────────────────────────
  async function handleAddToBasket() {
    if (!customizing) return
    setBusy(true)
    setError(null)

    try {
      // 1. Upload source (required)
      const ref = await uploadSource()
      if (!ref) {
        setBusy(false)
        return
      }

      // 2. Ensure basket
      const id = await ensureBasket()
      if (!id) { setBusy(false); return }

      // 3. Add line
      const key = crypto.randomUUID()
      const res = await fetch(`/api/v1/creation-basket/${id}/lines`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addIntentIdempotencyKey: key,
          cabinetId:               customizing.cabinetId,
          effectId:                customizing.effectId,
          digitalSkuId,
          configurationSnapshot:   customizing.configurationSnapshot,
          scopedSourceRefs:        [{ slot: 0, storageRef: ref, expiresAt: sourceExpiresAt }],
          sourceValidationState:   'valid',
          sourceExpiresAt,
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Failed to add item')
        setBusy(false)
        return
      }

      const { line } = await res.json()

      // 4. Add to local line list
      const newLine: LineView = {
        id:         line.id,
        cabinetId:  customizing.cabinetId,
        effectId:   customizing.effectId,
        label:      customizing.label,
        previewSrc: customizing.previewSrc,
        netMinor:   line.netMinor ?? null,
      }
      setLines(prev => [...prev, newLine])
      setCustomizing(null)

      // 5. Refresh quote
      await refreshQuote(id)
    } catch {
      setError('Network error — please try again')
    } finally {
      setBusy(false)
    }
  }

  // ── Remove line ─────────────────────────────────────────────────────────
  async function handleRemoveLine(lineId: string) {
    if (!basketId) return
    try {
      await fetch(`/api/v1/creation-basket/${basketId}/lines`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lineId }),
      })
      setLines(prev => prev.filter(l => l.id !== lineId))
      await refreshQuote(basketId)
    } catch { /* non-fatal */ }
  }

  // ── Checkout ────────────────────────────────────────────────────────────
  async function handleCheckout() {
    if (!basketId || lines.length === 0) return
    setCheckingOut(true)
    setError(null)
    try {
      const returnUrl = `${window.location.origin}/my-treasures`
      const res = await fetch(`/api/v1/creation-basket/${basketId}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnUrl }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Checkout failed')
        setCheckingOut(false)
        return
      }
      const { url } = await res.json()
      window.location.href = url
    } catch {
      setError('Network error — please try again')
      setCheckingOut(false)
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────

  const effects = effectsForCabinet(activeCabinet)
  const tierText = nextTierText(lines.length)
  const nextTierStep = TIER_STEPS.find(t => t.min > lines.length)
  const tierProgress = nextTierStep
    ? Math.min(1, lines.length / nextTierStep.min)
    : 1

  return (
    <>
      <div className="create-dev-banner" role="status">
        Development preview — not active in production until commercial approval
      </div>

      <div className="create-page">
        {/* ── Main: cabinet rail + effect grid ── */}
        <main className="create-main">
          {/* Cabinet rail */}
          <nav className="cabinet-rail" role="tablist" aria-label="Cabinet">
            {CABINET_ORDER.map(id => {
              const count = countForCabinet(id)
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={activeCabinet === id}
                  className="cabinet-tab"
                  onClick={() => setActiveCabinet(id)}
                >
                  {CABINET_LABELS[id]}
                  {count > 0 && (
                    <span className="effect-card__badge" style={{ position: 'static', display: 'inline-flex', marginLeft: '0.4rem', verticalAlign: 'middle' }}>
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Effect grid */}
          <section className="effect-floor" role="tabpanel">
            <p className="cabinet-heading">{CABINET_DESCRIPTIONS[activeCabinet]}</p>
            <div className="effect-grid">
              {effects.map(effect => {
                const inBasket = isInBasket(effect.effectId, effect.cabinetId)
                return (
                  <button
                    key={effect.effectId}
                    className="effect-card"
                    aria-pressed={inBasket}
                    onClick={() => !inBasket && setCustomizing(effect)}
                    disabled={inBasket}
                    title={inBasket ? 'Already in basket' : `Configure ${effect.label}`}
                  >
                    {inBasket && <span className="effect-card__badge" aria-label="In basket">✓</span>}
                    <img
                      src={effect.previewSrc}
                      alt={effect.label}
                      className="effect-card__img"
                      loading="lazy"
                    />
                    <div className="effect-card__body">
                      <p className="effect-card__label">{effect.label}</p>
                      <p className="effect-card__desc">{effect.description}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        </main>

        {/* ── Basket sidebar ── */}
        <aside className="create-sidebar" aria-label="Basket">
          <div className="basket-header">
            <h2 className="basket-title">Your Basket</h2>
          </div>

          <div className="basket-lines">
            {lines.length === 0 ? (
              <p className="basket-empty">Select an effect to begin crafting your miniatures.</p>
            ) : (
              lines.map(line => (
                <div key={line.id} className="basket-line">
                  <img src={line.previewSrc} alt={line.label} className="basket-line__img" />
                  <div className="basket-line__info">
                    <p className="basket-line__cabinet">{CABINET_LABELS[line.cabinetId as CabinetId] ?? line.cabinetId}</p>
                    <p className="basket-line__effect">{line.label}</p>
                    {line.netMinor !== null && (
                      <p className="basket-line__price">{formatCents(line.netMinor)}</p>
                    )}
                  </div>
                  <button
                    className="basket-line__remove"
                    aria-label={`Remove ${line.label}`}
                    onClick={() => handleRemoveLine(line.id)}
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Tier progress cue */}
          {lines.length > 0 && tierText && (
            <div className="tier-cue">
              <p className="tier-cue__text">{tierText}</p>
              <div className="tier-cue__bar">
                <div className="tier-cue__fill" style={{ width: `${tierProgress * 100}%` }} />
              </div>
            </div>
          )}

          {/* Quote totals */}
          {totals && lines.length > 0 && (
            <div className="basket-quote">
              <div className="quote-row quote-row--subtotal">
                <span>Subtotal</span>
                <span>{formatCents(totals.subtotalMinor)}</span>
              </div>
              {totals.savingsMinor > 0 && (
                <div className="quote-row quote-row--savings">
                  <span>Discount ({totals.discountBasisPoints / 100}%)</span>
                  <span>−{formatCents(totals.savingsMinor)}</span>
                </div>
              )}
              <div className="quote-row quote-row--total">
                <span>Total</span>
                <span>{formatCents(totals.totalMinor)}</span>
              </div>
            </div>
          )}

          {error && <p className="create-error" role="alert">{error}</p>}

          <div className="basket-actions">
            <button
              className="btn-checkout"
              disabled={lines.length === 0 || checkingOut}
              onClick={handleCheckout}
            >
              {checkingOut ? 'Redirecting…' : 'Checkout'}
            </button>
          </div>
        </aside>
      </div>

      {/* ── Customization compartment ── */}
      {customizing && (
        <>
          <div
            className="compartment-backdrop"
            onClick={() => !busy && setCustomizing(null)}
            aria-hidden="true"
          />
          <div className="compartment" role="dialog" aria-modal="true" aria-label={`Configure ${customizing.label}`}>
            <div className="compartment__header">
              <h3 className="compartment__title">{customizing.label}</h3>
              <button
                className="compartment__close"
                aria-label="Close"
                onClick={() => !busy && setCustomizing(null)}
              >
                ×
              </button>
            </div>

            <div className="compartment__body">
              {/* Source image upload */}
              <div className="source-upload">
                <span className="source-upload__label">Source Photo</span>
                {/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
                <label className="source-upload__zone">
                  {sourcePreviewUrl ? (
                    <img src={sourcePreviewUrl} alt="Source preview" className="source-upload__preview" />
                  ) : (
                    <div className="source-upload__placeholder" aria-hidden="true">📷</div>
                  )}
                  <div className="source-upload__meta">
                    <p className="source-upload__filename">
                      {sourceFile ? sourceFile.name : 'Choose a photo'}
                    </p>
                    <p className="source-upload__hint">JPEG / PNG / WebP · max 15 MB · min 512 px</p>
                    {uploadState === 'uploading' && (
                      <p className="source-upload__state">Uploading…</p>
                    )}
                    {uploadState === 'done' && (
                      <p className="source-upload__state" style={{ color: 'var(--success, #4A8A6E)' }}>Uploaded</p>
                    )}
                    {uploadState === 'error' && (
                      <p className="source-upload__state" style={{ color: 'var(--danger, #A85050)' }}>Upload failed — try again</p>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    aria-label="Choose source photo"
                  />
                </label>
              </div>
            </div>

            <div className="compartment__footer">
              <button
                className="btn-ghost"
                onClick={() => setCustomizing(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={handleAddToBasket}
                disabled={busy || !sourceFile}
              >
                {busy ? 'Adding…' : 'Add to Basket'}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
