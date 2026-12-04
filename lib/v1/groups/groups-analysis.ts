// lib/v1/groups/groups-analysis.ts
//
// The one examination of a Groups photograph: people counted, the age rule
// applied, quality advisories gathered. The signed-in analyze route and the
// guest intake both answer with this, so the two cannot drift apart.

import { NextResponse } from 'next/server'
import { analyzeUploadRouting } from '@/lib/shared/upload-routing'
import { analyzeSourceSet } from '@/lib/v1/groups/groups-refine'
import {
  groupsCreditCost,
  groupsAgeDecision,
  MIN_SUBJECTS,
  MAX_SUBJECTS,
} from '@/lib/v1/groups/groups-shared'

/** Face size in pixels on the shorter dimension. Under RED, likeness will
 *  probably soften; under YELLOW it may. Neither refuses. */
const FACE_RED_PX    = 80
const FACE_YELLOW_PX = 140

export async function examineGroupPhotos(
  sources: string[], openaiApiKey: string, t0: number, tag: string,
) {
  const result = await analyzeSourceSet({
    primaryB64:   sources[0],
    auxB64s:      sources.slice(1),
    openaiApiKey,
  })

  const evidence = result.per_photo.flatMap(p => p.faces)
  const complete = result.per_photo.length === sources.length && evidence.length >= result.total_subjects
  const agePolicy = groupsAgeDecision(complete ? evidence : [...evidence, { age_class: 'unknown', age_confidence: 0 }])
  if (agePolicy === 'blocked') return NextResponse.json({ ok: false, code: 'age_restricted', age_policy: agePolicy }, { status: 403 })

  // ── The count, and the price that follows ──
  //
  // Clamped to the range the silo actually supports. A zero here means
  // the analyzer found nobody, which is handled below as the one real
  // refusal.
  const subjectCount = Math.max(
    MIN_SUBJECTS,
    Math.min(result.total_subjects || 0, MAX_SUBJECTS),
  )

  const creditCost = groupsCreditCost(subjectCount)

  // ── Advisories ──
  //
  // Every one of these is something to SAY, not something to stop on.
  // The Concierge writes the words; this says what is true.
  const advisories: { kind: string; detail: string }[] = []

  const px = result.smallest_face_min_dim_px

  if (px != null && px < FACE_RED_PX) {
    advisories.push({
      kind:   'faces_small',
      detail: `smallest face about ${px}px`,
    })
  } else if (px != null && px < FACE_YELLOW_PX) {
    advisories.push({
      kind:   'faces_smallish',
      detail: `smallest face about ${px}px`,
    })
  }

  // Sharpness and lighting come per photo. Reported against the photo
  // they belong to, because "one of your five photos is soft" is
  // actionable and "your photos are soft" is not.
  result.per_photo.forEach(p => {
    if (p.sharpness === 'poor') {
      advisories.push({ kind: 'soft_focus',  detail: `photo ${p.photo_index + 1}` })
    }
    if (p.lighting === 'poor') {
      advisories.push({ kind: 'poor_light',  detail: `photo ${p.photo_index + 1}` })
    }
  })

  // ── The one refusal ──
  //
  // No face found anywhere is not a quality verdict, it is an absence.
  // There is nothing to craft and no render can fix it.
  const nothingToCraft =
    result.total_subjects === 0 ||
    result.per_photo.every(p => p.faces.length === 0)

  console.log(
    `[${tag}] ${Date.now() - t0}ms — photos=${result.photo_count} ` +
    `subjects=${result.total_subjects} credits=${creditCost} ` +
    `verdict=${result.verdict} smallest_face=${px ?? '-'} ` +
    `advisories=${advisories.map(a => a.kind).join(',') || '-'}`,
  )

  return NextResponse.json({ routing: await analyzeUploadRouting(sources[0], sources.length > 1 ? result.total_subjects : undefined),
    ok: !nothingToCraft,
    age_policy: agePolicy,

    /** Authoritative for pricing. The generator re-counts during its own
     *  pre-flight and logs any disagreement; the two use the same vision
     *  pass, so they should not differ. */
    subject_count: subjectCount,
    credit_cost:   creditCost,

    /** green | yellow | red, from the analyzer. Advisory in every case
     *  except nothing_to_craft below. */
    verdict:       result.verdict,

    advisories,

    /** Present so the glass can show a number rather than an adjective.
     *  The thresholds are echoed so they live in one place. */
    smallest_face_min_dim_px: px,
    face_thresholds: { red: FACE_RED_PX, yellow: FACE_YELLOW_PX },

    per_photo:   result.per_photo,
    photo_count: result.photo_count,

    /** The only state the glass should treat as a stop. */
    nothing_to_craft: nothingToCraft,
  })
}
