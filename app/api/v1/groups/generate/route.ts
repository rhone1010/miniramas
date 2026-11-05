// app/api/v1/groups/generate/route.ts
//
// Single-render endpoint for the Groups silo. REWRITTEN 2026-08-11.
//
// Pipeline, delegated to generateGroupsRender:
//   pre-flight face check -> NB2 -> per-figure score -> up to four
//   attempts -> Stability outpaint in margin mode.
//
// ── WHAT THIS REPLACES ─────────────────────────────────────────────────
//
// The previous route took style_id, preset_id, location_id, scale,
// arrangement, plaque_text, experimental_effect and refinement_tweak, and
// read final_pass, refined, expanded and swapped off the result. The flat
// catalog removed every one of those. An effect id and a subject count are
// the whole request now.
//
// ── SUBJECT COUNT IS THE PRICE ─────────────────────────────────────────
//
// It drives the framing clause, the scoring rule AND the credit band, so a
// wrong count is a wrong piece, scored against the wrong bar, at the wrong
// price.
//
// The old route accepted it from the client as `body.subject_count ||
// undefined` and the generator treated absence as "auto". That cannot
// stand now that money depends on it: a client that can send the count is
// a client that can pick its own price.
//
// The posture here is that the route ECHOES the band it computed rather
// than trusting anything. The credit gate charges; this reports what the
// craft should have cost, so a mismatch is visible in the log instead of
// being discovered in the ledger.
//
// ── THE FREE RETRY ─────────────────────────────────────────────────────
//
// When the gate is missed after four attempts, a token is written against
// the charge. It buys one more craft at no cost, and ONLY if the inputs
// change — a closer photograph when some figures missed, a different
// effect when most of them did.
//
// The four attempts are already paid for by the studio; that cost is sunk
// the moment the gate fails. Charging again for a fifth run on identical
// inputs would be charging twice for the same failure. A changed input is
// genuinely different work and is the thing most likely to succeed.
//
// Ungated it would be a reroll button. Gated, it is the only lever that
// improves the odds, and it lets the Curator ask the customer to DO
// something rather than to try again and hope.
//
// Issuing is non-fatal: a token that failed to write costs the studio a
// conversion, not the customer a craft.
//
// ── FAILING THE GATE IS NOT AN ERROR ───────────────────────────────────
//
// Four attempts that all miss the likeness bar return HTTP 200 with
// `passed: false`, an image, and a structured `failure`. The piece is
// offered alongside a refund rather than thrown away, and the Concierge
// speaks from the failure shape.
//
// A 4xx or 5xx from here means the render never happened. Do not conflate
// the two: one is a craft the customer may still want, the other is one
// they never got.

import { NextRequest, NextResponse } from 'next/server'
import { verdictOf, withVerdictHeaders, type GenerationVerdict } from '@/lib/analytics/generation-verdict'
import { checkInternalAuth } from '@/lib/store/internal-auth'

import { generateGroupsRender } from '@/lib/v1/groups/groups-generator'
import {
  GROUPS_EFFECTS,
  isGroupsFormat,
  type GroupsEffectId,
} from '@/lib/v1/groups/groups-effects'
import {
  MIN_SUBJECTS,
  MAX_SUBJECTS,
  type GroupsGenerateRequest,
} from '@/lib/v1/groups/groups-shared'


export const runtime = 'nodejs'

/**
 * Four NB2 calls, four vision calls and one Stability call in the worst
 * case. 300 is the ceiling this plan allows, and a twelve-person craft
 * that needs all four attempts can approach it.
 *
 * If timeouts start appearing here the answer is not a bigger number —
 * there is not one. It is fewer attempts, or moving the loop off the
 * request path.
 */
export const maxDuration = 300

export async function POST(req: NextRequest) {
  const t0 = Date.now()

  try {
    const auth = checkInternalAuth(req)
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
    const body = await req.json()

    // ── Sources ──
    //
    // Both shapes accepted. The old route took one source plus an
    // additional array; the flat pipeline thinks in one list, because a
    // multi_photo composite has no "primary" photograph — it has one per
    // person.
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

    if (sources.length !== 1) {
      return NextResponse.json({ error: 'one source image required' }, { status: 400 })
    }

    // ── Effect ──
    const effectId: GroupsEffectId = body.effect_id ?? body.effect

    if (!effectId) {
      return NextResponse.json({ error: 'effect_id required' }, { status: 400 })
    }
    if (!(effectId in GROUPS_EFFECTS)) {
      return NextResponse.json(
        { error: `unknown effect: ${effectId}`, known: Object.keys(GROUPS_EFFECTS) },
        { status: 400 },
      )
    }

    const effect = GROUPS_EFFECTS[effectId]

    // ── Subject count ──
    //
    // THE ROUTE DOES NOT DECIDE THIS.
    //
    // The count drives the framing clause, the scoring bar and the credit
    // band, so a caller that could set it could pick its own price. The
    // engine counts hero subjects itself in its pre-flight pass — the same
    // vision call that checks whether a face is visible at all — and that
    // number is authoritative.
    //
    // Anything sent here is a HINT. It is passed through, the generator
    // logs any disagreement, and the engine's number wins. It is used only
    // when the detection call errors outright, which is the generous
    // reading of an infrastructure failure.
    //
    // For multi_photo the photographs are the count and the generator
    // takes sources.length regardless of what arrives here.
    const hinted = Math.floor(Number(body.subject_count))
    const subjectCountHint = Number.isFinite(hinted)
      ? Math.max(MIN_SUBJECTS, Math.min(hinted, MAX_SUBJECTS))
      : MIN_SUBJECTS

    // ── Env ──
    const replicateApiToken = process.env.REPLICATE_API_TOKEN
    if (!replicateApiToken) {
      return NextResponse.json(
        { error: 'REPLICATE_API_TOKEN not configured' },
        { status: 500 },
      )
    }

    const openaiApiKey    = process.env.OPENAI_API_KEY    || undefined
    const stabilityApiKey = process.env.STABILITY_API_KEY || undefined

    // Not a warning, and not survivable. Without OpenAI there is no
    // likeness gate AND no subject count, so the craft cannot be framed,
    // scored or priced. The generator refuses rather than rendering
    // something it would have to charge a guessed amount for.
    if (!openaiApiKey) {
      console.error('[groups/generate] OPENAI_API_KEY missing — craft will be refused')
    }
    if (!stabilityApiKey) {
      console.warn('[groups/generate] STABILITY_API_KEY missing — piece will crop at the frame edge')
    }

    const isInternal = body.skip_scoring === true && body.internal === true

    // Format: '3:2' (landscape, default) or '9:16' (Mobile). Validated
    // by the generator against group count and effect capability.
    if (!isGroupsFormat(body.format)) return NextResponse.json({ error: 'format_not_allowed' }, { status: 400 })
    const format = body.format

    const generateRequest: GroupsGenerateRequest = {
      source_images_b64: sources,
      effect_id:         effectId,
      subject_count:     subjectCountHint,
      format,
      // Internal shoots only. A customer render is never unscored.
      skip_scoring:      isInternal,
      // Gift Wizard product composition (this whole route is internal: checkInternalAuth above). Absent on every other call.
      ...(typeof body.favorite_reference_b64 === 'string' && body.favorite_reference_b64.length > 100 ? { favorite_reference_b64: body.favorite_reference_b64 } : {}),
      ...(body.adaptation === 'favorite' ? { adaptation: 'favorite' as const } : {}),
      ...(body.product_composition === true ? { product_composition: true } : {}),
      ...(body.mug_panorama === true ? { mug_panorama: true } : {}),      // Gift Wizard mug panorama (shared/mug-panorama.ts)
      // Gift Wizard INITIAL previews (this whole route is internal): no margin outpaint, and a lower cap on NB2 attempts.
      ...(body.skip_outpaint === true ? { skip_outpaint: true } : {}),
      ...(Number.isInteger(body.max_attempts) && body.max_attempts >= 1 && body.max_attempts <= 4 ? { max_attempts: body.max_attempts } : {}),
    }

    console.log(
      `[groups/generate] start effect=${effectId} intake=${effect.intake} ` +
      `hint=${subjectCountHint} sources=${sources.length} format=${format} ` +
      `portfolio_item=${body.portfolio_item_id ?? '-'}`,
    )

    const result = await generateGroupsRender({
      request: generateRequest,
      replicateApiToken,
      openaiApiKey,
      stabilityApiKey,
    })
    const durationMs = Date.now() - t0

    console.log(
      `[groups/generate] done in ${durationMs}ms — ok=${result.ok} ` +
      `passed=${result.passed} subjects=${result.subject_count} ` +
      `format=${format} ` +
      `attempts=${result.attempts.length} ` +
      `outpainted=${result.outpainted} ` +
      `failure=${result.failure?.kind ?? '-'}`,
    )

    return withVerdictHeaders(NextResponse.json({ result }, { status: result.ok ? 200 : 500 }), verdictOf(result as any))   // analytics only: headers, not body

  } catch (e: any) {
    const msg = e?.message || 'unknown error'
    const durationMs = Date.now() - t0
    console.error(`[groups/generate] failed in ${durationMs}ms: ${msg}`)
    return NextResponse.json(
      { error: msg, duration_ms: durationMs },
      { status: 500 },
    )
  }
}
