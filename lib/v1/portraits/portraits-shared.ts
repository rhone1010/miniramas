// lib/v1/portraits/portraits-shared.ts
//
// Foundational types for the Portraits silo. Mirrors groups-shared.ts but
// scoped to single-subject. Style-first architecture is preserved so the
// frontend pattern lifts cleanly from Groups:
//   - user picks a STYLE first (Realistic / Resolving / Tribal Mask / Statue)
//   - the style determines which materials are available
//   - selecting a different style resets the material picker
//
// Pipeline divergence per style mirrors Groups:
//   • Realistic + Resolving — single-face likeness scoring (≥8 threshold).
//   • Tribal Mask + Tribal Statue — holistic caricature scoring (≥6).
//
// Note: foundation lifted from Groups intentionally. The carryover doc
// flagged that material/location vocabulary may evolve once UI Claude has
// done its pass on the Liten visual register for portrait pieces — bust,
// cameo, glass etching etc. For now we keep the Groups vocabulary so the
// pipeline shape is the only thing under test.

// ═══════════════════════════════════════════════════════════════
// STYLES — primary axis. Picked first; resets material on change.
// ═══════════════════════════════════════════════════════════════

export type PortraitsStyleId =
  | 'realistic'
  | 'people_resolving'
  | 'artists_gallery'

export const STYLE_LABELS: Record<PortraitsStyleId, string> = {
  realistic:         'Realistic',
  people_resolving:  'Person Resolving',
  artists_gallery:   'Artists Gallery',
}

export const STYLE_DESCRIPTIONS: Record<PortraitsStyleId, string> = {
  realistic:
    'A single subject rendered in lifelike detail in the chosen material. Intact bust on a sculpted base, or upper-body transformation, depending on material.',
  people_resolving:
    'The subject emerges gradually from a smooth flowing organic mass — fully resolved at the face and shoulders, abstracting downward into a sculptural base.',
  artists_gallery:
    'Subject reinterpreted in fine-art media — impressionist impasto, torn-paper topography, and other gallery-register artistic treatments. Each material is a complete artistic statement, not a uniform material wrap.',
}

export const STYLE_ORDER: PortraitsStyleId[] = [
  'realistic',
  'people_resolving',
  'artists_gallery',
]

// ═══════════════════════════════════════════════════════════════
// MATERIALS — initial set mirrors Groups. Will evolve to portrait-
// specific vocabulary (bust / cameo / glass-etching / etc.) once UI
// Claude finishes the Liten register pass.
// ═══════════════════════════════════════════════════════════════

export type PortraitsPresetId =
  | 'bronze'
  | 'iron'
  | 'stone'
  | 'jade'
  | 'ebony'
  | 'reclaimed_bronze'
  | 'petrified_wood'
  | 'cast_glass'
  | 'stained_glass'
  | 'ice'
  | 'mercury'
  | 'neon'
  | 'sea_glass'
  | 'polished_gold'
  | 'driftwood_resin'
  | 'coral'
  | 'tidewood'
  | 'lichen_granite'
  | 'petal_sculpture'
  | 'sand_form'
  | 'sandstone'
  | 'plushy'
  | 'chocolate'
  | 'balloon_face'
  | 'quilted'
  | 'origami'
  | 'porcelain'
  | 'beaded'
  | 'impressionist'
  | 'watercolour'
  | 'charcoal_chalk'
  | 'sheet_music'
  | 'pencil_sketch'
  | 'oil_impasto'
  | 'linocut'
  | 'folded_book'
  | 'magic_energy'
  | 'ukiyo_e'
  | 'cubism'
  | 'art_deco'
  | 'art_nouveau'
  | 'daguerreotype'
  | 'dragon_skin'
  | 'fire_face'
  | 'retro_robot'
  | 'forest_guardian'
  | 'clockwork'
  | 'starfield'
  | 'crystallized'
  | 'elizabethan'
  | 'renaissance'
  | 'deco_twenties'
  | 'victorian'
  | 'samurai'
  | 'wild_west'
  | 'persian_court'
  | 'victorian_woman'
  | 'renaissance_woman'
  | 'persian_court_woman'
  | 'wild_west_woman'
  | 'deco_twenties_woman'
  | 'samurai_woman'
  | 'elizabethan_woman'
  | 'action_figure'
  | 'designer_vinyl'
  | 'mini_figure'
  | 'mosaic_portrait'
  | 'marionettes_portrait'
  | 'nesting_dolls_portrait'
  | 'paper_puppets_portrait'
  | 'tin_windup_portrait'
  | 'fabulous_fifties_man'
  | 'fabulous_fifties_woman'
  | 'disco_king'
  | 'disco_queen'
  | 'union_soldier'
  | 'southern_belle'
  | 'egyptian_pharaoh'
  | 'egyptian_queen'
  | 'roman_general'
  | 'roman_empress'
  | 'viking_warrior'
  | 'viking_shieldmaiden'
  | 'wwii_soldier'
  | 'rosie_the_riveter'

export const PRESET_LABELS: Record<PortraitsPresetId, string> = {
  bronze:               'Bronze',
  iron:                 'Iron',
  stone:                'Quartzite',
  jade:                 'Carved Jade',
  ebony:                'Ebony',
  reclaimed_bronze:     'Reclaimed Bronze',
  petrified_wood:       'Petrified Wood',
  cast_glass:           'Cast Glass',
  stained_glass:        'Stained Glass',
  ice:                  'Frost & Ice',
  mercury:              'Liquid Mercury',
  neon:                 'Neon Drawing',
  sea_glass:            'Sea Glass',
  polished_gold:        'Polished Gold',
  driftwood_resin:      'Driftwood & Resin',
  coral:                'Living Reef',
  tidewood:             'Tidewood',
  lichen_granite:       'Lichen Granite',
  petal_sculpture:      'Petal Sculpture',
  sand_form:            'Sand Form',
  sandstone:            'Sandstone',
  plushy:               'Plushy',
  chocolate:            'Chocolate',
  balloon_face:         'Balloon',
  quilted:              'Quilted',
  origami:              'Origami',
  porcelain:            'Porcelain',
  beaded:               'Beaded',
  impressionist:        'Impressionist',
  watercolour:          'Watercolour',
  charcoal_chalk:       'Charcoal & Chalk',
  sheet_music:          'Sheet Music',
  pencil_sketch:        'Pencil Sketch',
  oil_impasto:          'Oil Impasto',
  linocut:              'Linocut',
  folded_book:          'Folded Book',
  magic_energy:         'Magic Energy',
  ukiyo_e:              'Ukiyo E',
  cubism:               'Cubism',
  art_deco:             'Art Deco',
  art_nouveau:          'Art Nouveau',
  daguerreotype:        'Daguerreotype',
  dragon_skin:          'Dragon Skin',
  fire_face:            'Fire & Ember',
  retro_robot:          'Atomic Age Robot',
  forest_guardian:      'Forest Guardian',
  clockwork:            'Clockwork',
  starfield:            'Starfield',
  crystallized:         'Crystallized',
  elizabethan:          'Elizabethan Portrait',
  renaissance:          'Renaissance Portrait',
  deco_twenties:        'Deco Twenties',
  victorian:            'Victorian Portrait',
  samurai:              'Samurai',
  wild_west:            'Wild West',
  persian_court:        'Persian Court',
  victorian_woman:      'Victorian Woman',
  renaissance_woman:    'Renaissance Woman',
  persian_court_woman:  'Persian Court Woman',
  wild_west_woman:      'Wild West Woman',
  deco_twenties_woman:  'Deco Twenties Woman',
  samurai_woman:        'Samurai Woman',
  elizabethan_woman:    'Elizabethan Woman',
  /* added 2026-09-15 with the registry (effect-registry.ts): labels as it has them */
  action_figure:        'Action Figure',
  designer_vinyl:       'Vinyl Figure',
  mini_figure:          'Mini Figure',
  mosaic_portrait:      'Mosaic',
  /* Toys silo, 2026-10-16 */
  marionettes_portrait:   'Marionettes',
  nesting_dolls_portrait: 'Nesting Dolls',
  paper_puppets_portrait: 'Paper Puppets',
  tin_windup_portrait:    'Tin Wind-Ups',
  /* Period costumes, 2026-11-11 (explicit man/woman pairs; see PERIOD_WOMAN_VARIANT) */
  fabulous_fifties_man: 'Fabulous Fifties',
  fabulous_fifties_woman: 'Fabulous Fifties Woman',
  disco_king: 'Disco',
  disco_queen: 'Disco Queen',
  union_soldier: 'Civil War',
  southern_belle: 'Southern Belle',
  egyptian_pharaoh: 'Ancient Egypt',
  egyptian_queen: 'Egyptian Queen',
  roman_general: 'Ancient Rome',
  roman_empress: 'Roman Empress',
  viking_warrior: 'Viking Age',
  viking_shieldmaiden: 'Viking Shieldmaiden',
  wwii_soldier: 'World War II',
  rosie_the_riveter: 'Rosie the Riveter',
}

// ── STYLE → MATERIALS ─────────────────────────────────────────
// Derived from effect-registry.ts `category`. The Artists Gallery silo IS the
// artists_gallery style; every other silo is realistic. people_resolving is a
// user-selectable treatment, not a silo — it keeps a hand-picked subset.
// Regenerate from the registry after any catalog change.
export const STYLE_MATERIALS: Record<PortraitsStyleId, PortraitsPresetId[]> = {
  realistic: [
    'bronze', 'iron', 'stone', 'jade',
    'ebony', 'reclaimed_bronze', 'petrified_wood', 'cast_glass',
    'stained_glass', 'ice', 'mercury', 'neon',
    'sea_glass', 'polished_gold', 'driftwood_resin', 'coral',
    'tidewood', 'lichen_granite', 'petal_sculpture', 'sand_form',
    'sandstone', 'plushy', 'chocolate', 'balloon_face',
    'quilted', 'origami', 'porcelain', 'beaded',
    'folded_book', 'magic_energy', 'ukiyo_e', 'cubism',
    'art_deco', 'art_nouveau', 'daguerreotype', 'dragon_skin',
    'fire_face', 'retro_robot', 'forest_guardian', 'clockwork',
    'starfield', 'crystallized', 'elizabethan', 'renaissance',
    'deco_twenties', 'victorian', 'samurai', 'wild_west',
    'persian_court', 'victorian_woman', 'renaissance_woman', 'persian_court_woman',
    'wild_west_woman', 'deco_twenties_woman', 'samurai_woman', 'elizabethan_woman',
    'action_figure', 'designer_vinyl', 'mini_figure', 'mosaic_portrait',
    'marionettes_portrait', 'nesting_dolls_portrait', 'paper_puppets_portrait', 'tin_windup_portrait',
    'fabulous_fifties_man', 'fabulous_fifties_woman', 'disco_king', 'disco_queen',
    'union_soldier', 'southern_belle', 'egyptian_pharaoh', 'egyptian_queen',
    'roman_general', 'roman_empress', 'viking_warrior', 'viking_shieldmaiden',
    'wwii_soldier', 'rosie_the_riveter',
  ],
  people_resolving: [
    'ebony', 'bronze', 'iron', 'stone',
  ],
  artists_gallery: [
    'impressionist', 'watercolour', 'charcoal_chalk', 'sheet_music',
    'pencil_sketch', 'oil_impasto', 'linocut',
  ],
}

// ═══════════════════════════════════════════════════════════════
// LOCATIONS
// ═══════════════════════════════════════════════════════════════

export type LocationId =
  | 'mantel'
  | 'tea_house'
  | 'pedestal'
  | 'gradient'
  | 'wall_mount'
  | 'plushy_shelf'

export const LOCATION_LABELS: Record<LocationId, string> = {
  mantel:        'Mantel',
  tea_house:     'Tea House',
  pedestal:      'Pedestal',
  gradient:      'Gradient',
  wall_mount:    'Wall Mount',
  plushy_shelf:  'Plushy Shelf',
}

export const LOCATION_ORDER: LocationId[] = [
  'mantel', 'pedestal', 'gradient', 'tea_house', 'wall_mount', 'plushy_shelf',
]

export const STYLE_LOCATIONS: Record<PortraitsStyleId, LocationId[]> = {
  realistic:         ['mantel', 'pedestal', 'gradient'],
  people_resolving:  ['mantel', 'pedestal', 'gradient'],
  // Artists Gallery prompts bake in their own museum/gallery location —
  // pedestal is the conceptual match. UI can hide the location picker
  // for this style since the prompt overrides it anyway.
  artists_gallery:   ['pedestal'],
}

/**
 * Resolve the active location given style + material + user pick.
 * - material === 'plushy' forces 'plushy_shelf'
 * - otherwise uses user pick if valid for the style; falls back to first allowed.
 */
export function resolveLocation(
  style:     PortraitsStyleId,
  material:  PortraitsPresetId,
  userPick?: LocationId,
): LocationId {
  if (material === 'plushy') return 'plushy_shelf'
  const allowed = STYLE_LOCATIONS[style] || []
  if (userPick && allowed.includes(userPick)) return userPick
  return allowed[0] || 'pedestal'
}

// ═══════════════════════════════════════════════════════════════
// LIGHTING
// ═══════════════════════════════════════════════════════════════

export type LightingMode = 'gallery' | 'collectible'

export const LIGHTING_MODE_BY_LOCATION: Record<LocationId, LightingMode> = {
  mantel:        'collectible',
  tea_house:     'gallery',
  pedestal:      'collectible',
  gradient:      'gallery',
  wall_mount:    'gallery',
  plushy_shelf:  'collectible',
}

// ═══════════════════════════════════════════════════════════════
// SCALE / COMPOSITION
// ═══════════════════════════════════════════════════════════════

export type Scale = 'close_up' | 'fill'

export const SCALE_LABELS: Record<Scale, string> = {
  close_up: 'With Margin',
  fill:     'Filled',
}

// ═══════════════════════════════════════════════════════════════
// FRAMING — the three locked customer framings (S1.1).
// Replaces the old single hardcoded bust. Framing selects the lead
// composition block in the prompt builder AND implies the aspect —
// the customer no longer picks aspect separately. Framing is the
// source of truth; a conflicting client `aspect` is ignored.
// ═══════════════════════════════════════════════════════════════

export type Framing = 'bust' | 'signature' | 'statuesque'

export const FRAMING_LABELS: Record<Framing, string> = {
  bust:       'Bust',
  signature:  'Signature Pose',
  statuesque: 'Three-Quarter',
}

// Signature Pose is the new default and the house piece.
export const DEFAULT_FRAMING: Framing = 'signature'

// framing → aspect (authoritative; framing wins over any client aspect).
export const ASPECT_FOR_FRAMING: Record<Framing, string> = {
  bust:       '1:1',
  signature:  '1:1',
  statuesque: '3:4',
}

/* ── OUTPUT ASPECT, INDEPENDENT OF FRAMING ────────────────────────
   Framing and aspect are separate concerns and were fused here: framing
   picks the verbatim composition block that describes the subject, and the
   table above happened to be the only thing that ever set a canvas shape.
   Three framings collapse to two ratios, so 4:3 was unreachable -- not
   because NB2 cannot do it (landscapes, houses, groups and actionmini all
   ask it for 4:3) but because Portraits had no way to say so.

   These are the ratios a Portrait may be rendered on. Deliberately NOT the
   full NB2 list: this is the set Discovery's Format step offers, and
   widening it is a product decision.

   9:16 ADDED 2026-09-18 -- matrix B2, on Rich's ruling that Mobile is a real
   fourth format. Native, not a crop of 3:4 and not an alias: NB2 has rendered
   9:16 for the wallpaper room since August (shared/render-aspect.ts:54). A
   Portrait asked for 9:16 also carries PHONE_COMPOSITION, the clause that
   puts the subject low with a quiet upper third -- reused verbatim from
   render-aspect.ts rather than written again, because a phone screen is the
   same fact whichever room asks about it. See portraits-prompt.ts. */
export const PORTRAIT_OUTPUT_ASPECTS = ['1:1', '3:4', '4:3', '9:16'] as const
export type PortraitOutputAspect = typeof PORTRAIT_OUTPUT_ASPECTS[number]

/* PRODUCT COMPOSITIONS (Gift Wizard) may use NB2.1's other verified ratios (read from the model's schema, 2026-10-17). They are
   accepted ONLY from the server's own internal call that says product_composition: true (route.ts). Discovery's four ratios above, the
   route's answer to everyone else and every default aspect are unchanged. */
export const PORTRAIT_PRODUCT_ASPECTS = [...PORTRAIT_OUTPUT_ASPECTS, '2:3', '3:2', '4:5', '5:4', '16:9', '21:9'] as const
export type PortraitProductAspect = typeof PORTRAIT_PRODUCT_ASPECTS[number]
export function isPortraitProductAspect(v: unknown): v is PortraitProductAspect {
  return typeof v === 'string' && (PORTRAIT_PRODUCT_ASPECTS as readonly string[]).includes(v)
}

export function isPortraitOutputAspect(v: unknown): v is PortraitOutputAspect {
  return typeof v === 'string' && (PORTRAIT_OUTPUT_ASPECTS as readonly string[]).includes(v)
}

// Legacy bridge: the old engine vocabulary never reached the prompt
// builder, but the UI's pre-trio data used `full_body`. Anything still
// carrying it maps to Statuesque.
export function normalizeFraming(v: unknown): Framing {
  if (v === 'bust' || v === 'signature' || v === 'statuesque') return v
  if (v === 'full_body') return 'statuesque'
  return DEFAULT_FRAMING
}

// ── Resolution → output dimensions (per aspect) ────────────────
// NB2 renders at an aspect_ratio string with no pixel control, so the
// resolution tier is realized as a post-render resize to these exact
// dimensions. The long edge is the tier; the short edge follows the
// framing's aspect. 2K @ 1:1 = 2048×2048; 2K @ 3:4 = 1536×2048.
export type ResolutionTier = '1k' | '2k' | '4k'

const LONG_EDGE_PX: Record<ResolutionTier, number> = {
  '1k': 1024,
  '2k': 2048,
  '4k': 4096,
}

export function isResolutionTier(v: unknown): v is ResolutionTier {
  return v === '1k' || v === '2k' || v === '4k'
}

export function outputDimensions(
  framing: Framing,
  resolution: ResolutionTier,
  outputAspect?: string | null,
): { width: number; height: number } {
  const long = LONG_EDGE_PX[resolution]

  /* THE CROP TRAP THIS CLOSES. Stage 4 resizes to these dimensions with
     fit:'cover', and this used to read the ratio off the FRAMING. A render
     produced on a 4:3 canvas with framing 'bust' would be resized to bust's
     square and cropped back to 1:1 -- silently, after the fact, undoing the
     whole point of asking for 4:3.

     It is inert today: Stage 4 only runs when a resolution tier is set, and
     the portfolio render path never sets one. It would have bitten the first
     time anyone added a tier there. */
  const ratio = outputAspect ?? ASPECT_FOR_FRAMING[framing]
  const [w, h] = ratio.split(':').map(Number)
  if (!w || !h || !isFinite(w) || !isFinite(h)) return { width: long, height: long }

  /* Long edge is the larger side, whichever it is. For the two ratios that
     existed before this argument, the arithmetic is unchanged: 3:4 gives
     width = long*3/4, height = long; 1:1 gives a square. */
  return w >= h
    ? { width: long, height: Math.round((long * h) / w) }
    : { width: Math.round((long * w) / h), height: long }
}

// ═══════════════════════════════════════════════════════════════
// PIPELINE CONFIG — per-style branching
// ═══════════════════════════════════════════════════════════════

export type ScoringMode = 'single_face_likeness' | 'holistic_caricature'

export type GeneratorType = 'nb2' | 'gpt-image-1'

export interface StylePipelineConfig {
  faceSwapEnabled:  boolean
  scoringMode:      ScoringMode
  scoringThreshold: number
  passTwoEnabled:   boolean
  generator:        GeneratorType
  // Stability outpaint after Stage 1. Adds canvas padding around the
  // rendered bust so the subject doesn't fill the frame. NB2 ignored
  // prompt-based margin directives; outpaint is the real mechanism.
  expandEnabled:    boolean
  expandPercent:    number    // % of original dimension added to each side
}

export const STYLE_PIPELINE: Record<PortraitsStyleId, StylePipelineConfig> = {
  realistic: {
    // 2026-05 — Pass 2 (gpt-image-1 refine) flipped OFF. The v2 sculpture-
    // only Pass 2 fixed the photo-paste failure but couldn't hold face
    // identity against gpt-image-1's regen prior. Pass 1 NB2 with the
    // likeness-reinforcement tail (see portraits-prompt.ts) preserves
    // identity better on its own. Re-enable only if a face-preserving
    // step is wired into Stage 2 (face swap, not prompt-only refine).
    //
    // Outpaint enabled — 10% padding per side. 20% stranded the bust;
    // 5% wasn't enough room; 10% sits in the middle. The original
    // tight crop was the wrong reference point — what we want is the
    // bust feeling intentionally placed in a scene, not crammed.
    faceSwapEnabled:  false,
    scoringMode:      'single_face_likeness',
    scoringThreshold: 8,
    passTwoEnabled:   false,
    generator:        'nb2',
    expandEnabled:    false,   // outpaint removed — cost + blurry mirrored margin
    expandPercent:    0,
  },
  people_resolving: {
    faceSwapEnabled:  false,
    scoringMode:      'single_face_likeness',
    scoringThreshold: 8,
    passTwoEnabled:   false,
    generator:        'nb2',
    expandEnabled:    false,   // outpaint removed — cost + blurry mirrored margin
    expandPercent:    0,
  },
  // Artists Gallery — full custom prompts per material (impressionist
  // impasto, torn-paper topography). Each prompt bakes in its own
  // composition, location, lighting, and DoF — outpaint disabled so we
  // don't fight the in-prompt confinement. NB2 with source-conditioned
  // input handles identity.
  artists_gallery: {
    faceSwapEnabled:  false,
    scoringMode:      'single_face_likeness',
    scoringThreshold: 8,
    passTwoEnabled:   false,
    generator:        'nb2',
    expandEnabled:    false,
    expandPercent:    0,
  },
}

// ═══════════════════════════════════════════════════════════════
// STYLE REFERENCE ASSETS — kept as empty stubs for API surface parity
// with Groups. The original Groups loader was producing repeated ENOENT
// warnings because public/style_refs/*.jpg never existed in deployment.
// Portraits ships from day one with the stub empty.
// ═══════════════════════════════════════════════════════════════

export interface StyleReferenceEntry {
  default: string[]
  solo?:   string[]
}

export const STYLE_REFERENCE_ASSETS: Record<PortraitsStyleId, StyleReferenceEntry> = {
  realistic:         { default: [] },
  people_resolving:  { default: [] },
  artists_gallery:   { default: [] },
}

export function resolveStyleReferencePaths(
  styleId:      PortraitsStyleId,
  _unused?:     number,
): string[] {
  const entry = STYLE_REFERENCE_ASSETS[styleId]
  return entry?.default || []
}

// ═══════════════════════════════════════════════════════════════
// REQUEST / RESULT TYPES
// ═══════════════════════════════════════════════════════════════

export interface PortraitsRefinements {
  craftDetail?: boolean
  sceneDetail?: boolean
}

// ── POSE ──────────────────────────────────────────────────────
// The one thing composed at request time. Every other part of a Portraits
// prompt is whole and sent verbatim (bodies-are-whole, 2026-08-01); pose is
// the deliberate exception, because the customer chooses it after the effect.
//
// Rich wrote and shot all five 2026-08-03 against neon, mercury and starfield
// — the three darkest bodies in the catalog — and the bodies held their own
// light and background in every case. The lighting language inside these
// clauses is his and stays.
//
// 'as_photographed' is the default and appends NOTHING: the source pose is
// preserved by saying nothing about it.
export type PortraitsPoseId =
  | 'as_photographed'
  | 'smiling'
  | 'laughing'
  | 'thoughtful'
  | 'dramatic'
  | 'goofy'

export const DEFAULT_POSE: PortraitsPoseId = 'as_photographed'

// ═════════════════════════════════════════════════════════════
// STYLE REFERENCE CLAUSE
// ═════════════════════════════════════════════════════════════
// Appended only when a plate is actually sent. Without it NB2 reads the
// trailing image as a person to resemble rather than a sample to imitate,
// and copies its facial structure and expression along with its costume.
// Observed on renaissance_woman 2026-08-03: the plate's narrow oval, long
// nose and closed mouth all reached the render.
//
// Composed, not baked into the 63 bodies, because it must not be present
// when no plate is sent — a reference to a non-existent image is noise.

export const STYLE_REF_CLAUSE =
  'The additional image is a style reference only. Take from it the period, ' +
  'costume, setting, material, palette and lighting. Take nothing of the ' +
  'face: the facial structure, proportions, features, hair and expression ' +
  'come from the source photograph alone. The person in the style reference ' +
  'is not the subject.'

export const POSE_PHRASE: Record<PortraitsPoseId, string> = {
  as_photographed: '',

  smiling:
    'A warm, genuine smile with relaxed eyes and natural confidence.',

  laughing:
    'Caught in an authentic burst of laughter, eyes bright and full of life. ' +
    'Maintain likeness.',

  thoughtful:
    'Eyes focused into the distance with a calm, reflective expression.',

  dramatic:
    'Frozen mid-performance, leaning forward with one hand extended as if ' +
    'commanding the room. Powerful expression and dynamic posture. ' +
    'Camera moves in to neck and face, camera angle even with the neck.',

  goofy:
    'A playful, exaggerated expression with a silly face, raised eyebrows or ' +
    'crossed eyes while remaining unmistakably the same person.',
}

export function isPoseId(v: any): v is PortraitsPoseId {
  return typeof v === 'string' && v in POSE_PHRASE
}

// ═════════════════════════════════════════════════════════════
// SUBJECT — the gender axis
// ═════════════════════════════════════════════════════════════
// Mirrors the `Subject` type in style-refs.ts. Declared here rather than
// imported because style-refs.ts is server-only — it reads the filesystem
// and must never reach the browser.

export type PortraitsSubject = 'man' | 'woman'

/**
 * Age bracket from analyze. Mirrors DetectedAgeGroup in portraits-refine.ts,
 * declared here so the request type does not pull a server-only module.
 */
export type PortraitsAgeGroup =
  | 'child' | 'teen' | 'young' | 'adult' | 'mature' | 'senior'

const YOUNG_AGE_GROUPS = new Set<string>(['child', 'teen'])

/**
 * Whether to send style-reference plates at all.
 *
 * Every plate in the catalog is an adult, and a style ref outranks the source
 * photograph — so an adult plate drags a child's face toward an adult one.
 * A child plate would do the same thing with a different child. For a young
 * subject the body alone is the safer instruction: weaker on style, but it
 * cannot overwrite the face.
 *
 * Revisit when child plates exist per effect.
 */
export function isAgeGroup(v: unknown): v is PortraitsAgeGroup {
  return v === 'child' || v === 'teen' || v === 'young' ||
         v === 'adult' || v === 'mature' || v === 'senior'
}

export function shouldSendStyleRefs(ageGroup?: string | null): boolean {
  return !(ageGroup && YOUNG_AGE_GROUPS.has(ageGroup))
}

export function isSubject(v: unknown): v is PortraitsSubject {
  return v === 'man' || v === 'woman'
}

/** analyze's detected_gender ('f' | 'm' | null) -> a subject. */
export function subjectFromDetectedGender(g: unknown): PortraitsSubject | undefined {
  if (g === 'f') return 'woman'
  if (g === 'm') return 'man'
  return undefined
}

/**
 * The effect id to actually render, given the subject.
 *
 * Seven Another Age effects carry a `_woman` twin with its own prompt body
 * and its own plates. A woman asking for `elizabethan` should get
 * `elizabethan_woman`. Everything else — every material effect — has no
 * twin and resolves to itself; the subject still filters its plates.
 */
export const PERIOD_WOMAN_VARIANT: Partial<Record<PortraitsPresetId, PortraitsPresetId>> = {
  fabulous_fifties_man: 'fabulous_fifties_woman',
  disco_king:           'disco_queen',
  union_soldier:        'southern_belle',
  egyptian_pharaoh:     'egyptian_queen',
  roman_general:        'roman_empress',
  viking_warrior:       'viking_shieldmaiden',
  wwii_soldier:         'rosie_the_riveter',
}

export function resolvePresetForSubject(
  presetId: PortraitsPresetId,
  subject?: PortraitsSubject,
): PortraitsPresetId {
  if (subject !== 'woman') return presetId
  if (presetId.endsWith('_woman')) return presetId
  // The period costumes pair by an explicit table, not by the `_woman` suffix.
  const paired = PERIOD_WOMAN_VARIANT[presetId]
  if (paired) return paired
  const variant = `${presetId}_woman` as PortraitsPresetId
  return variant in PRESET_LABELS ? variant : presetId
}

export interface PortraitsGenerateRequest {
  source_image_b64:        string
  additional_images_b64?:  string[]
  style_reference_b64?:    string

  style_id:                PortraitsStyleId
  preset_id:               PortraitsPresetId
  location_id?:            LocationId
  // Chosen on the pose floor. Absent → DEFAULT_POSE, which appends nothing.
  pose_id?:                PortraitsPoseId

  // Gender of the person in the source, from analyze's detected_gender.
  // Selects the gendered prompt body where one exists (elizabethan ->
  // elizabethan_woman) and filters the style-ref plates. Absent or 'man'
  // leaves the requested preset untouched.
  subject?:                PortraitsSubject

  // Age bracket from analyze. 'child' and 'teen' suppress the style-ref
  // plates — see shouldSendStyleRefs. Absent means plates are sent.
  age_group?:              PortraitsAgeGroup
  scale?:                  Scale
  aspect_ratio?:           string

  // Three-framings (S1.1). framing selects the lead composition block and
  // implies the aspect (see ASPECT_FOR_FRAMING). The route derives aspect
  // from framing and sets aspect_ratio accordingly; a client aspect that
  // disagrees is ignored. Absent → DEFAULT_FRAMING ('signature').
  framing?:                Framing

  /* AN EXPLICIT CANVAS, WHEN THE CALLER MEANS IT. Overrides the
     framing-derived aspect above -- and only this field does. It is
     deliberately NOT `aspect_ratio`: portraits.html sends
     aspect_ratio:'1:1' on every single request (portraits.html:6821) and
     relies on the route discarding it, so honouring that field would pin
     every live Portraits render to square and break Statuesque's 3:4.
     Nothing existing sends output_aspect_ratio, so nothing existing
     changes. Absent → the framing-derived aspect, byte for byte.
     Validated against PORTRAIT_OUTPUT_ASPECTS at the route. */
  output_aspect_ratio?:    PortraitOutputAspect | PortraitProductAspect
  /** Server-internal (Gift Wizard): lets output_aspect_ratio be any PORTRAIT_PRODUCT_ASPECTS ratio. Never set by Discovery. */
  product_composition?:    boolean
  /** Server-internal: additional_images_b64[0] is the customer's approved artwork to adapt to this frame (shared/favorite-adaptation.ts). */
  adaptation?:             'favorite'
  /** Server-internal (Gift Wizard mug): the direct 21:9 panorama (shared/mug-panorama.ts): the effect prompt plus the approved modifier, ONE NB2.1 call at 21:9 and 1K. */
  mug_panorama?:           boolean
  // Resolution tier → realized as a post-render resize to outputDimensions().
  // Absent → no resize (native NB2 size; preserves legacy caller behavior).
  resolution?:             ResolutionTier

  refinements?:            PortraitsRefinements
  notes?:                  string
  refinement_tweak?:       string
  refine?:                 boolean
  is_preview?:             boolean

  // Plaque text shown on the sculpture's base. See groups-prompt.ts notes —
  // NB2 confabulates plausible-but-fictional surnames if you don't pass
  // explicit plaque text. Behaviour:
  //   undefined / empty → DEFAULT_PLAQUE_TEXT ("Liten & Co · 2025")
  //   string            → inscribed verbatim
  //   null              → no plaque ("clean unmarked base")
  plaque_text?:            string | null

  // Curator-curated upper-body concept (see portraits-curator.ts). Set when
  // the user picked one of three Curator-generated interpretations after
  // analyzeSourceSet flagged body_coverage as 'face_only'. The description
  // is woven into the prompt to give NB2 an explicit bust silhouette to
  // render around the face — prevents the model from inventing hats,
  // hands, full torsos, or producing severed-head failures.
  //   undefined → no concept selected (normal flow)
  //   string    → concept description, injected into prompt
  upper_body_concept?:     string | null

  // Advanced lighting bundle. See PortraitsAdvanced below.
  advanced?:               PortraitsAdvanced
}

// Mirrors state.advanced on the frontend (lifted from Groups).
export interface PortraitsAdvanced {
  beam?:       'off' | 'on'
  threePoint?: 'off' | 'on'
  brightness?: '0' | '5' | '10' | '15'
  enhanced?:   'off' | 'on'
}

export const DEFAULT_PLAQUE_TEXT = 'Liten & Co · 2025'

// ─── SCORING SHAPES ────────────────────────────────────────────

// We re-use PerFigureScore so the result shape stays compatible with any
// downstream consumer expecting the Groups field name. For Portraits the
// array always has length 1.
export interface PerFigureScore {
  figure_index: number
  score:        number
  reason:       string
}

export interface HolisticCaricatureScore {
  overall_score:     number
  emotional_capture: number
  craft_quality:     number
  composition:       number
  reason:            string
}

export interface PortraitsAttempt {
  attempt:                  number
  prompt_used?:             string
  duration_ms:              number
  per_figure_scores?:       PerFigureScore[]
  caricature_score?:        HolisticCaricatureScore
  passed:                   boolean
  pass_reason:              string
}

export interface PortraitsGenerateResult {
  ok:                    boolean
  image_b64:             string | null
  prompt_used:           string
  style:                 PortraitsStyleId
  preset:                PortraitsPresetId
  location:              LocationId
  subject_count:         number   // always 1; preserved for shape parity with Groups

  refined:               boolean
  refine_ms:             number | null
  refine_decision:       string
  expanded:              boolean
  expand_ms:             number | null
  expand_skip:           string | null
  swapped:               boolean
  swap_ms:               number | null
  swap_skip:             string | null

  faces_detected_source: number
  faces_detected_render: number
  face_match_strategy:   'embedding' | 'positional' | 'manual' | 'fallback'

  attempts:              PortraitsAttempt[]
  final_pass:            boolean
  final_reason:          string

  fatal_error:           string | null
  error_code?:           string
  retryable?:            boolean
  duration_ms:           number
}

// ═══════════════════════════════════════════════════════════════
// SCORING — Realistic + Resolving (single-face threshold)
// ═══════════════════════════════════════════════════════════════
//
// Portraits uses a flat threshold rather than the size-tiered evaluator
// Groups needs. There is one subject; either the face matches or it doesn't.
// Default threshold ≥8 (carryover spec). Anything less retries once.

export const SINGLE_FACE_THRESHOLD = 8
export const MAX_ATTEMPTS          = 2

export function evaluateSingleFaceScore(
  s: PerFigureScore,
  threshold: number = SINGLE_FACE_THRESHOLD,
): { passed: boolean; reason: string } {
  if (s.score >= threshold) {
    return {
      passed: true,
      reason: `pass: ${s.score}/10 ≥ ${threshold}/10`,
    }
  }
  return {
    passed: false,
    reason: `fail: ${s.score}/10 < ${threshold}/10 — "${s.reason}"`,
  }
}

// ═══════════════════════════════════════════════════════════════
// SCORING — Tribal styles (holistic caricature) — same as Groups
// ═══════════════════════════════════════════════════════════════

export const CARICATURE_THRESHOLD = 6

export function evaluateCaricatureScore(
  s: HolisticCaricatureScore,
): { passed: boolean; reason: string } {
  const avg = (s.emotional_capture + s.craft_quality + s.composition) / 3
  const rounded = Math.round(avg * 10) / 10
  if (s.overall_score >= CARICATURE_THRESHOLD && avg >= CARICATURE_THRESHOLD) {
    return {
      passed: true,
      reason: `pass: overall ${s.overall_score}/10, sub-avg ${rounded}/10 (essence ${s.emotional_capture}, craft ${s.craft_quality}, composition ${s.composition})`,
    }
  }
  return {
    passed: false,
    reason: `fail: overall ${s.overall_score}/10, sub-avg ${rounded}/10 — threshold ${CARICATURE_THRESHOLD}/10`,
  }
}

// ═══════════════════════════════════════════════════════════════
// LIMITS / DEFAULTS
// ═══════════════════════════════════════════════════════════════

export const MAX_SOURCE_IMAGES = 4

export const DEFAULT_STYLE: PortraitsStyleId = 'realistic'

// Pricing is flat — 10 credits per image regardless of effect. Tier selection
// was removed 2026-08-02 along with the tier map; first in the list is the default.
export function defaultMaterialForStyle(style: PortraitsStyleId): PortraitsPresetId {
  return STYLE_MATERIALS[style][0]
}

// Portraits skews vertical by default — a bust reads best in 3:4 or 2:3.
// Wide aspects (16:9, 3:2) trigger NB2 to compose grand scenes around a
// single bust, which fights the product. Carryover spec: vertical defaults
// only, no 16:9.
export function defaultAspectForStyle(_style: PortraitsStyleId): string {
  return '3:4'
}
