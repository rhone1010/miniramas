// app/api/v1/groups/analyze/route.ts
//
// ONE GATE, AT ANALYZE. Written 2026-08-19.
//
// Returns everything that has to be known BEFORE money moves: how many
// people are in the photograph, what the craft therefore costs, and
// whether the source is good enough to be worth crafting.
//
// ── WHY THIS ROUTE HAD TO EXIST ────────────────────────────────────────
//
// It did not, while counting was the only job — the generator counts
// subjects in its own pre-flight pass and that number is authoritative.
//
// But the count sets the PRICE, and the pre-flight runs after the credit
// gate has already charged. Quality analysis has the same problem in
// worse form: refusing a photograph the customer has already paid to
// craft is the wrong order of events.
//
// So both move here, ahead of checkout. The glass calls this, shows the
// price and any advisory, and only then gates.
//
// This is the "one gate at analyze" fix noted as the permanent answer in
// portraits.html and never built. Groups gets it first.
//
// ── QUALITY IS ADVISORY, NOT A REFUSAL ─────────────────────────────────
//
// Rich's ruling, carried from Portraits: a sharp 600px photo renders
// better than a blurry 2000px one, so pixel dimensions are the wrong
// signal to refuse on. The hard resolution banner was retired there for
// exactly that reason and it is not reintroduced here.
//
// The real safety net is downstream and already built: four attempts, a
// per-figure likeness gate, and a refund offered when it still misses.
// That catches the photographs a px threshold would only have guessed at,
// and it costs a render rather than a sale.
//
// So this route WARNS. It does not decline. The one exception is a
// photograph with no usable face at all, which is not a quality judgment
// but an absence — there is nothing to craft.
//
// ── TWO THRESHOLD SETS EXISTED AND DISAGREED ───────────────────────────
//
// RESOLUTION-GATE-NOTES.md: face red under 50px, yellow 50-79.
// portraits.html:            face red under 80px, yellow under 140.
//
// Portraits was deliberately stricter so its warning fired before the
// generate gate would decline. Groups does not need that margin, because
// Groups does not hard-decline on face size at all.
//
// The numbers below are the Portraits ones, because they are the ones
// tuned against renders. They are stated ONCE, here, and the glass reads
// them from the response rather than restating them.

import { NextRequest, NextResponse } from 'next/server'
import { examineGroupPhotos } from '@/lib/v1/groups/groups-analysis'
import { getUser } from '@/lib/store/auth'
import { MAX_SOURCE_IMAGES } from '@/lib/v1/groups/groups-shared'

export const runtime     = 'nodejs'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  /* THE MOMENT OF INTENT IS THE MOMENT OF CAPTURE. Rich, 25 August.
     Upload is analyze, and analyze is where the account begins - the site
     is public now and this was an open vision-model tap with no account
     behind it. Same answer the money routes give; the glass upload card
     is built on catching exactly this 401. */
  const authedUser = await getUser().catch(() => null)
  if (!authedUser) {
    return NextResponse.json({ ok: false, reason: 'not_signed_in' }, { status: 401 })
  }


  const t0 = Date.now()

  try {
    const body = await req.json()

    // Both shapes accepted, same as generate.
    const sources: string[] = Array.isArray(body.source_images_b64)
      ? body.source_images_b64.filter((s: unknown) => typeof s === 'string')
      : [
          ...(typeof body.source_image_b64 === 'string' ? [body.source_image_b64] : []),
          ...(Array.isArray(body.additional_images_b64)
            ? body.additional_images_b64.filter((s: unknown) => typeof s === 'string')
            : []),
        ]

    if (!sources.length) {
      return NextResponse.json(
        { error: 'source_images_b64 required' },
        { status: 400 },
      )
    }

    if (sources.length > MAX_SOURCE_IMAGES) {
      return NextResponse.json(
        { error: `too many source images: ${sources.length}`, max: MAX_SOURCE_IMAGES },
        { status: 400 },
      )
    }

    const openaiApiKey = process.env.OPENAI_API_KEY
    if (!openaiApiKey) {
      // Refused, not defaulted. Without this there is no count, and
      // without a count there is no price.
      console.error('[groups/analyze] OPENAI_API_KEY missing')
      return NextResponse.json(
        { error: 'analysis unavailable', retryable: true },
        { status: 503 },
      )
    }

    return await examineGroupPhotos(sources, openaiApiKey, t0, 'groups/analyze')

  } catch (e: any) {
    const msg = e?.message || 'unknown error'
    console.error(`[groups/analyze] failed in ${Date.now() - t0}ms: ${msg}`)
    return NextResponse.json(
      { error: msg, duration_ms: Date.now() - t0 },
      { status: 500 },
    )
  }
}
