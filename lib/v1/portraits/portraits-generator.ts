// lib/v1/portraits/portraits-generator.ts
//
// Orchestrator for the Portraits silo. Mirrors groups-generator.ts but
// scoped to single-subject. Pipeline branches by style:
//
// Realistic + Resolving (NB2):
//   Stage 0  Pre-flight face-visibility detection
//   Stage 1  NB2 image-to-image generate (minimal prompt — portraits-prompt.ts)
//   Stage 2  SKIPPED — Pass 2 disabled per pipeline config
//   Stage 3  SKIPPED — no post-process margin (subject-IS-the-piece silo
//            per the carryover doc; NB2 native framing ships)
//   Stage 4  SKIPPED — face swap disabled per pipeline config
//   Stage 5  Single-face fidelity scoring with up to 1 retry on threshold fail
//
// Tribal Wall Masks + Tribal Statue (gpt-image-1):
//   Stage 0  Pre-flight face-visibility detection
//   Stage 1  gpt-image-1 generate
//   Stage 2  SKIPPED
//   Stage 3  SKIPPED
//   Stage 4  SKIPPED — likeness intentionally abstracted
//   Stage 5  Holistic caricature scoring with up to 1 retry on threshold fail
//
// Diverges from groups-generator in these ways:
//   - No subject_count plumbing (always 1).
//   - No arrangement parameter.
//   - Single-face scoring instead of size-tiered per-figure scoring.
//   - Different evaluator (evaluateSingleFaceScore vs evaluateGroupScores).
//   - The result object preserves shape parity with Groups (per_figure_scores
//     is a length-1 array) for frontend symmetry.

import { MUG_PANORAMA_REQUEST, mugPanoramaPrompt } from '../shared/mug-panorama'
import { buildPortraitsPrompt } from './portraits-prompt'
import { hasBody, buildEffectPrompt } from './portraits-bodies'
import { buildReplicateRequest, buildRequestForModel, modelLabel } from '../shared/model-routing'
import { POSE_PHRASE, DEFAULT_POSE, isPoseId, STYLE_REF_CLAUSE } from './portraits-shared'
import { applyFavoriteAdaptation } from '../shared/favorite-adaptation'
import { loadStyleRefs, MAX_STYLE_REFS } from './style-refs'
/* The phone framing clause and the ratio that earns it, from the one file
   that owns both. Imported, never restated -- see the append below. */
import { PHONE_COMPOSITION, WALLPAPER_ASPECT } from '../shared/render-aspect'
import sharp from 'sharp'
import {
  scoreSingleFaceFidelity,
  scoreHolisticCaricature,
  detectFaceVisibility,
} from './portraits-refine'
import {
  evaluateSingleFaceScore,
  evaluateCaricatureScore,
  resolveLocation,
  defaultAspectForStyle,
  normalizeFraming,
  outputDimensions,
  STYLE_PIPELINE,
  MAX_ATTEMPTS,
  MAX_SOURCE_IMAGES,
  isSubject,
  resolvePresetForSubject,
  shouldSendStyleRefs,
  type PortraitsSubject,
  SINGLE_FACE_THRESHOLD,
  type PortraitsGenerateRequest,
  type PortraitsGenerateResult,
  type PortraitsAttempt,
  type PortraitsStyleId,
  type PortraitsPresetId,
  type LocationId,
  type Scale,
  type ResolutionTier,
  type PerFigureScore,
  type HolisticCaricatureScore,
} from './portraits-shared'

const SYNC_WAIT_SECONDS = 60
const POLL_MAX_ATTEMPTS = 30
const POLL_DELAY_MS     = 2000

// ─── PRIMARY ENTRY POINT ─────────────────────────────────────────

export interface GeneratePortraitsInput {
  request:           PortraitsGenerateRequest
  replicateApiToken: string
  openaiApiKey?:     string
  stabilityApiKey?:  string   // accepted for shape parity with Groups; unused
  refineOverride?:   boolean
}

export async function generatePortraitsRender(
  input: GeneratePortraitsInput,
): Promise<PortraitsGenerateResult> {

  const t0  = Date.now()
  const req = input.request

  const styleId:    PortraitsStyleId  = req.style_id
  const pipeline                       = STYLE_PIPELINE[styleId]
  // Subject drives two things: which prompt body is used (the seven Another
  // Age effects carry a `_woman` twin) and which style-ref plates are served.
  // Absent means the caller did not pass analyze's detected_gender through.
  // Set below, after Stage 0. An explicit request value wins; otherwise
  // detection supplies it. `let` because Stage 0 has not run yet.
  let subject: PortraitsSubject | undefined =
    isSubject(req.subject) ? req.subject : undefined
  let ageGroup: string | undefined =
    typeof req.age_group === 'string' ? req.age_group : undefined
  const scale:      Scale             = req.scale || 'close_up'
  const aspectRatio:string            = req.aspect_ratio || defaultAspectForStyle(styleId)

  // Stage 0: face-visibility detection. For Portraits subject_count is
  // informational only — we always render one piece. But we still log
  // when the source has more than one hero subject so the silo can
  // surface that to the user via the analyze endpoint.
  let detectedFaceVisible = true
  let detectedSubjectCount = 1
  if (input.openaiApiKey) {
    try {
      const det = await detectFaceVisibility({
        sourceImageB64: req.source_image_b64,
        openaiApiKey:   input.openaiApiKey,
      })
      detectedFaceVisible  = det.face_visible
      detectedSubjectCount = det.subject_count_estimate

      // Detection fills the gender axis when the caller did not. This is the
      // whole reason the axis works without any client change: the vision
      // call already happens, so gender costs nothing extra.
      if (!subject && det.gender) subject = det.gender === 'f' ? 'woman' : 'man'
      if (!ageGroup && det.age_group) ageGroup = det.age_group
      console.log(
        `[portraits] detect: face_visible=${det.face_visible} ` +
        `count=${det.subject_count_estimate} gender=${det.gender || 'none'} ` +
        `age=${det.age_group || 'none'} reason="${det.reason}"`,
      )
      if (det.subject_count_estimate > 1) {
        console.log(
          `[portraits] source has ${det.subject_count_estimate} hero subjects — ` +
          `NB2 will render whichever is most prominent`,
        )
      }
    } catch (e: any) {
      console.warn(`[portraits] detection failed: ${e?.message}`)
    }
  }

  // Preset resolved AFTER detection so the gendered body swap can use it.
  const presetId: PortraitsPresetId = resolvePresetForSubject(req.preset_id, subject)
  if (presetId !== req.preset_id) {
    console.log(`[portraits] subject=${subject} preset ${req.preset_id} -> ${presetId}`)
  }

  // Locations resolved AFTER detection so we have everything in one place.
  const locationId: LocationId = resolveLocation(styleId, presetId, req.location_id)

  // Pass 2 decision: explicit override > pipeline config.
  const refineEnabled = input.refineOverride !== undefined
    ? input.refineOverride
    : pipeline.passTwoEnabled
  const refineDecision = input.refineOverride !== undefined
    ? `explicit (override=${input.refineOverride})`
    : `pipeline: style=${styleId}, passTwoEnabled=${pipeline.passTwoEnabled}, refine=${refineEnabled}`

  // Style references. A caller-supplied ref wins outright — that path is how
  // the bench and one-off tests pin a specific plate. Otherwise load the
  // effect's own plates from disk. Either way capped at MAX_STYLE_REFS; NB2
  // takes 14 images total and one source plus two refs is well inside.
  // Every plate in the catalog is an adult, and a style ref outranks the
  // source. For a child or teen we send none and let the body carry the
  // effect — an adult plate would pull the face toward an adult one.
  const sendRefs = shouldSendStyleRefs(ageGroup)
  const styleRefs: string[] = req.style_reference_b64
    ? [req.style_reference_b64]
    : (sendRefs ? loadStyleRefs(presetId, { subject }) : [])
  if (!sendRefs) {
    console.log(`[portraits] style refs suppressed — age_group=${ageGroup}`)
  }

  console.log(
    `[portraits] style_refs=${styleRefs.length}/${MAX_STYLE_REFS} ` +
    `src=${req.style_reference_b64 ? 'request' : 'disk'} preset=${presetId} ` +
    `subject=${subject || 'none'}`,
  )

  const attempts: PortraitsAttempt[] = []
  let finalImageB64: string | null = null
  let finalPromptUsed = ''

  // Telemetry survives across attempts.
  let lastRefined        = false
  let lastRefineMs:      number | null = null
  let lastExpanded       = false
  let lastExpandMs:      number | null = null
  let lastExpandSkip:    string | null = null
  const lastSwapped      = false
  const lastSwapMs:      number | null = null
  let lastSwapSkip:      string | null = null
  let lastFacesSrc       = detectedSubjectCount
  let lastFacesRender    = 0
  const lastMatchStrategy: 'embedding' | 'positional' | 'manual' | 'fallback' = 'fallback'

  // ─── ATTEMPT LOOP ────────────────────────────────────────────
  const maxAttempts = req.mug_panorama ? MUG_PANORAMA_REQUEST.maxAttempts : MAX_ATTEMPTS        // the mug panorama is ONE NB2.1 call: a below-bar likeness is recorded, never regenerated
  for (let attemptIdx = 1; attemptIdx <= maxAttempts; attemptIdx++) {

    const attemptT0 = Date.now()
    console.log(
      `[portraits] attempt ${attemptIdx}/${maxAttempts} ` +
      `style=${styleId} preset=${presetId} location=${locationId}`,
    )

    // Build prompt. portraits-bodies.ts is authoritative and its bodies are
    // WHOLE — sent verbatim, nothing prepended, appended or composed. Effects
    // not yet ported fall through to the legacy block builder. Remove the
    // fallback once every id in the registry resolves through hasBody().
    const promptFromBody = hasBody(presetId)
    const promptBody = promptFromBody
      ? buildEffectPrompt(presetId)
      : buildPortraitsPrompt({
          presetId,
          locationId,
          scale,
          framing:          req.framing,
          plaqueText:       req.plaque_text,
          advanced:         req.advanced,
          upperBodyConcept: req.upper_body_concept,
        })
    // Pose — the one composed element. Appended AFTER the whole body so the
    // body's own material, framing and background are read first.
    const poseId = isPoseId(req.pose_id) ? req.pose_id : DEFAULT_POSE
    const posePhrase = POSE_PHRASE[poseId]
    const posed = posePhrase ? `${promptBody}\n\n${posePhrase}` : promptBody

    /* ── THE PHONE CLAUSE, BORROWED NOT REWRITTEN (matrix B2/B3) ────
       A Portrait may now be rendered at 9:16. A tall frame needs the subject
       placed for it, or NB2 centres a bust in a phone-shaped canvas and the
       result is a square picture with dead space above and below it.

       That instruction already exists and is already Rich's. PHONE_COMPOSITION
       was written for the wallpaper room in August, and render-aspect.ts
       explains at length why it is a constant rather than a sentence inside
       each body: a body says what the picture is OF, the surface says what
       shape it comes out in, and when those share a string they argue. The
       same fact is true here, so the same constant is used -- there is no
       second wording that can drift from the first.

       APPENDED HERE rather than inside a prompt builder, because
       portraits-bodies.ts is authoritative and its bodies are sent VERBATIM:
       buildEffectPrompt is the path nearly every effect takes and it composes
       nothing. This is the layer where pose is already appended after the
       whole body, and the only one both prompt paths pass through. Every
       other ratio appends nothing -- MAIN_COMPOSITION's documented behaviour,
       not a special case. */
    const framedForShape = req.output_aspect_ratio === WALLPAPER_ASPECT
      ? `${posed}\n\n${PHONE_COMPOSITION}`
      : posed
    // Gift Wizard product composition: the approved artwork is sent as the second image, and this says what the two images are.
    // Added only when asked for AND an image is really sent; every other request gets framedForShape unchanged.
    const framed = applyFavoriteAdaptation(framedForShape, { adaptation: req.adaptation, referenceImages: (req.additional_images_b64 || []).length })

    // Style-reference clause. Only when a plate is actually sent — otherwise
    // it points at an image that is not there.
    const prompt = styleRefs.length > 0
      ? `${framed}\n\n${STYLE_REF_CLAUSE}`
      : framed
    // The mug panorama: the unchanged effect prompt (bronze corrected) plus the approved modifier is what NB2.1 is sent and what is recorded.
    const sentPrompt = req.mug_panorama ? mugPanoramaPrompt('portraits', presetId, prompt) : prompt

    finalPromptUsed = sentPrompt

    console.log(
      `[portraits/prompt] src=${promptFromBody ? 'bodies' : 'legacy'} pose=${poseId} ` +
      `style=${styleId} preset=${presetId} location=${locationId} ` +
      `chars=${prompt.length} refclause=${styleRefs.length > 0} ` +
      `has_advanced=${!!req.advanced} ` +
      `has_concept=${!!req.upper_body_concept}`,
    )

    // ── Stage 1: generate (branches on pipeline.generator) ──
    let imageB64: string
    try {
      imageB64 = await callNB2({
        prompt:              sentPrompt,
        sourceImageB64:      req.source_image_b64,
        additionalImagesB64: req.additional_images_b64 || [],
        styleReferenceB64s:  styleRefs,
        aspectRatio:         req.mug_panorama ? MUG_PANORAMA_REQUEST.aspect : aspectRatio,
        ...(req.mug_panorama ? { resolution: MUG_PANORAMA_REQUEST.resolution } : {}),
        replicateApiToken:   input.replicateApiToken,
        effectId:            presetId,
      })
    } catch (e: any) {
      const msg = e?.message || `${pipeline.generator} generate failed`
      console.error(`[portraits] attempt ${attemptIdx} ${pipeline.generator} failed: ${msg}`)
      return buildFatalResult({
        msg, prompt: sentPrompt, styleId, presetId, locationId,
        refineDecision, attempts, t0,
      })
    }


    // ── Stage 2: REMOVED 2026-08-01 ──
    // gpt-image-1 Pass 2 deleted. It was dead in every STYLE_PIPELINE
    // (passTwoEnabled=false) and could not hold face identity against
    // gpt-image-1's regen prior. lastRefined stays false; the `refined`
    // and `refine_ms` response fields are retained for shape parity.

    // ── Stage 3: SKIPPED (no post-process margin) ──
    // Subject-IS-the-piece silo. Empty Stage 3 is intentional per the
    // carryover doc — Groups proved NB2 native framing is good with the
    // minimal prompt. Adding outpaint/crop here would fight the model.

    // ── Stage 4: face swap (off by default per pipeline config) ──
    if (pipeline.faceSwapEnabled) {
      // Mirrors Groups: portraits-faceswap module not lifted; if/when
      // needed, port and wire here.
      lastSwapSkip = 'portraits-faceswap not wired'
      console.warn(`[portraits] face swap requested but no portraits-faceswap module wired yet — skipping`)
    } else {
      lastSwapSkip = `pipeline: faceSwapEnabled=false for style=${styleId}`
    }

    // ── Stage 5: scoring + evaluate (branches by style) ──
    let perFigureScore:  PerFigureScore | undefined
    let caricatureScore: HolisticCaricatureScore | undefined
    let evalPassed = false
    let evalReason = 'no scoring performed'

    if (input.openaiApiKey) {
      try {
        if (pipeline.scoringMode === 'single_face_likeness') {
          perFigureScore = await scoreSingleFaceFidelity({
            sourceImageB64:   req.source_image_b64,
            renderedImageB64: imageB64,
            openaiApiKey:     input.openaiApiKey,
          })
          const result = evaluateSingleFaceScore(perFigureScore, pipeline.scoringThreshold || SINGLE_FACE_THRESHOLD)
          evalPassed = result.passed
          evalReason = result.reason
          lastFacesRender = 1
        } else {
          caricatureScore = await scoreHolisticCaricature({
            sourceImageB64:   req.source_image_b64,
            renderedImageB64: imageB64,
            openaiApiKey:     input.openaiApiKey,
          })
          const result = evaluateCaricatureScore(caricatureScore)
          evalPassed = result.passed
          evalReason = result.reason
        }
      } catch (e: any) {
        console.warn(`[portraits] scoring failed: ${e?.message}`)
        evalReason = `scoring error: ${e?.message}`
      }
    }

    const attempt: PortraitsAttempt = {
      attempt:           attemptIdx,
      prompt_used:       sentPrompt,
      duration_ms:       Date.now() - attemptT0,
      per_figure_scores: perFigureScore ? [perFigureScore] : undefined,
      caricature_score:  caricatureScore,
      passed:            evalPassed,
      pass_reason:       evalReason,
    }
    attempts.push(attempt)

    if (evalPassed || attemptIdx === maxAttempts) {
      finalImageB64 = imageB64
      console.log(`[portraits] attempt ${attemptIdx} ${evalPassed ? 'PASSED' : 'EXHAUSTED'} — ${evalReason}`)
      break
    }

    console.log(`[portraits] attempt ${attemptIdx} FAILED — ${evalReason}; retrying`)
  }


  // ── Stage 3: REMOVED 2026-08-01 ──
  // Local canvas-pad outpaint deleted. expandEnabled was false on every
  // style — the mirrored blurred margin read as a defect. The `expanded`,
  // `expand_ms` and `expand_skip` response fields are retained.
  lastExpandSkip = 'stage removed 2026-08-01'

  // ── Stage 4 (post-attempt): resolution → output dimensions ───
  // NB2 has no pixel control (it renders at the aspect_ratio string), so
  // the resolution tier is realized here as a resize to exact dimensions
  // for the framing's aspect. Only runs when resolution is set — legacy
  // callers without it keep NB2's native size. Aspect already matches the
  // framing (route derives aspect_ratio from framing), so this is a clean
  // scale, not a crop. Non-fatal: on failure the un-resized image ships.
  if (finalImageB64 && req.resolution) {
    try {
      const framing = normalizeFraming(req.framing)
      /* The override has to reach the resize too, or Stage 4 crops a 4:3
         render back to the framing's square with fit:'cover'. */
      const { width, height } = outputDimensions(
        framing, req.resolution as ResolutionTier, req.output_aspect_ratio ?? null,
      )
      finalImageB64 = (
        await sharp(Buffer.from(finalImageB64, 'base64'))
          .resize(width, height, { fit: 'cover', kernel: 'lanczos3' })
          .jpeg({ quality: 95 })
          .toBuffer()
      ).toString('base64')
      console.log(`[portraits] resized → ${width}×${height} (${req.resolution} @ ${framing})`)
    } catch (e: any) {
      console.warn(`[portraits] resize failed (non-fatal): ${e?.message}`)
    }
  }

  return {
    ok:                    true,
    image_b64:             finalImageB64,
    prompt_used:           finalPromptUsed,
    style:                 styleId,
    preset:                presetId,
    location:              locationId,
    subject_count:         1,
    refined:               lastRefined,
    refine_ms:             lastRefineMs,
    refine_decision:       refineDecision,
    expanded:              lastExpanded,
    expand_ms:             lastExpandMs,
    expand_skip:           lastExpandSkip,
    swapped:               lastSwapped,
    swap_ms:               lastSwapMs,
    swap_skip:             lastSwapSkip,
    faces_detected_source: lastFacesSrc,
    faces_detected_render: lastFacesRender,
    face_match_strategy:   lastMatchStrategy,
    attempts,
    final_pass:            attempts[attempts.length - 1]?.passed || false,
    final_reason:          attempts[attempts.length - 1]?.pass_reason || 'no attempts',
    fatal_error:           null,
    duration_ms:           Date.now() - t0,
  }
}

// ─── HELPERS ────────────────────────────────────────────────────

function buildFatalResult(args: {
  msg:             string
  prompt:          string
  styleId:         PortraitsStyleId
  presetId:        PortraitsPresetId
  locationId:      LocationId
  refineDecision:  string
  attempts:        PortraitsAttempt[]
  t0:              number
}): PortraitsGenerateResult {
  return {
    ok:                    false,
    image_b64:             null,
    prompt_used:           args.prompt,
    style:                 args.styleId,
    preset:                args.presetId,
    location:              args.locationId,
    subject_count:         1,
    refined:               false,
    refine_ms:             null,
    refine_decision:       args.refineDecision,
    expanded:              false,
    expand_ms:             null,
    expand_skip:           null,
    swapped:               false,
    swap_ms:               null,
    swap_skip:             null,
    faces_detected_source: 0,
    faces_detected_render: 0,
    face_match_strategy:   'fallback',
    attempts:              args.attempts,
    final_pass:            false,
    final_reason:          `Stage 1 failure: ${args.msg}`,
    fatal_error:           args.msg,
    error_code:            'nb2_failed',
    retryable:             true,
    duration_ms:           Date.now() - args.t0,
  }
}

// ─── NB2 CALL ───────────────────────────────────────────────────

export async function callNB2(input: {
  prompt:              string
  sourceImageB64:      string
  additionalImagesB64: string[]
  styleReferenceB64s:  string[]
  aspectRatio:         string
  /** NB2.1's resolution tier ('1K'); absent = the model's default, exactly as before. */
  resolution?:         string
  replicateApiToken:   string
  /** The effect being generated: its approved model (lib/v1/shared/model-routing.ts) is used. Absent = NB2.1, as for the Foyer callers. */
  effectId?:           string
}): Promise<string> {

  const sourceUris = [
    input.sourceImageB64,
    ...input.additionalImagesB64,
  ].slice(0, MAX_SOURCE_IMAGES).map(b => `data:image/jpeg;base64,${b}`)

  // Style refs appended AFTER the sources, in order. Position matters — NB2
  // reads the trailing images as style, the leading ones as subject.
  const styleUris = (input.styleReferenceB64s || [])
    .slice(0, MAX_STYLE_REFS)
    .map(b => `data:image/jpeg;base64,${b}`)

  const imageInput = [...sourceUris, ...styleUris]

  const args = { prompt: input.prompt, imageInput, aspectRatio: input.aspectRatio, resolution: input.resolution }
  const request = input.effectId ? buildReplicateRequest('portraits', input.effectId, args) : buildRequestForModel('NB2.1', 'portraits', args)
  const label = modelLabel(request.model)

  console.log(
    `[portraits/generate] ${label} aspect=${input.aspectRatio} ` +
    `sources=${sourceUris.length}${styleUris.length ? ` +${styleUris.length} style_ref` : ''} ` +
    `prompt_chars=${input.prompt.length}`,
  )

  const body = request.body

  const res = await fetch(request.url, {
    method:  'POST',
    headers: {
      'Authorization': `Token ${input.replicateApiToken}`,
      'Content-Type':  'application/json',
      'Prefer':        `wait=${SYNC_WAIT_SECONDS}`,
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Replicate POST failed (${res.status}): ${errText.slice(0, 240)}`)
  }

  const prediction = await res.json()

  if (prediction.status === 'succeeded' && prediction.output) {
    return await fetchAndEncode(pickOutputUrl(prediction.output))
  }

  if (prediction.urls?.get) {
    for (let i = 0; i < POLL_MAX_ATTEMPTS; i++) {
      await new Promise(r => setTimeout(r, POLL_DELAY_MS))
      const pollRes = await fetch(prediction.urls.get, {
        headers: { 'Authorization': `Token ${input.replicateApiToken}` },
      })
      if (!pollRes.ok) throw new Error(`poll failed (${pollRes.status})`)
      const polled = await pollRes.json()
      if (polled.status === 'succeeded' && polled.output) {
        return await fetchAndEncode(pickOutputUrl(polled.output))
      }
      if (polled.status === 'failed' || polled.status === 'canceled') {
        throw new Error(`prediction ${polled.status}: ${polled.error || ''}`)
      }
    }
  }

  throw new Error(`${label} timed out — status=${prediction.status}`)
}

function pickOutputUrl(output: any): string {
  if (typeof output === 'string') return output
  if (Array.isArray(output) && output.length > 0) return output[0]
  throw new Error('NB2 output URL not found')
}

async function fetchAndEncode(url: string): Promise<string> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`output fetch failed (${r.status})`)
  return Buffer.from(await r.arrayBuffer()).toString('base64')
}
