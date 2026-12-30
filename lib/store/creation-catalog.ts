// lib/store/creation-catalog.ts
//
// Creation-basket effect catalog — derived at module load from the
// three authoritative registries.  Do not add effect entries here;
// edit the source registry and re-export via this file.
//
//   Portraits  → lib/v1/portraits/effect-registry.ts  (EFFECTS)
//   Pets       → lib/v1/pets/pets-catalog-35.ts        (PETS_35)
//   Action     → lib/v1/action/actionmini-presets.ts   (ACTION_MINI_PRESETS)
//
// Filtering rules
//   Portraits: body === 'live' only; _woman twin variants excluded
//               (they are routed by detected_gender, not a distinct product).
//   Pets:      all PETS_35 entries — the catalog is already curated.
//   Action:    all ACTION_MINI_PRESETS entries.
//
// configurationSnapshot carries the styleId that dispatchCreationJob passes
// to generatePortraitsRender.  Artists-gallery silo → 'artists_gallery';
// every other silo → 'realistic'.
//
// Preview paths follow deterministic conventions:
//   Portraits / Action  /previews/effects/<effectId>/man.jpg
//   Pets                /previews/pets/pets_<effectId>.jpg
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { EFFECTS }              from '@/lib/v1/portraits/effect-registry'
import { PETS_35 }              from '@/lib/v1/pets/pets-catalog-35'
import { ACTION_MINI_PRESETS }  from '@/lib/v1/action/actionmini-presets'

export type CabinetId = 'portraits' | 'pets' | 'action'

export interface EffectDef {
  cabinetId:              CabinetId
  effectId:               string
  label:                  string
  description:            string
  previewSrc:             string
  configurationSnapshot:  Record<string, unknown>
}

export const CABINET_LABELS: Record<CabinetId, string> = {
  portraits: 'Portraits',
  pets:      'Pets',
  action:    'Action Shot',
}

export const CABINET_DESCRIPTIONS: Record<CabinetId, string> = {
  portraits: 'Transform a person into a sculpted miniature portrait.',
  pets:      'Transform a pet photo into a collectible sculpture.',
  action:    'Transform a group photo into action figure minis.',
}

export const CABINET_ORDER: CabinetId[] = ['portraits', 'pets', 'action']

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Gendered-twin suffixes: these variants are routed by detected_gender,
 *  not independently selectable by the customer. */
const GENDERED_SUFFIXES = ['_woman']

function isGenderedTwin(id: string): boolean {
  return GENDERED_SUFFIXES.some(s => id.endsWith(s))
}

function portraitStyleId(siloId: string): string {
  return siloId === 'artists_gallery' ? 'artists_gallery' : 'realistic'
}

/** Fallback preview — used when the effect has no known preview image. */
const PORTRAIT_FALLBACK = '/previews/effects/bronze/man.jpg'
const PETS_FALLBACK     = '/previews/pets/pets_bronze.jpg'
const ACTION_FALLBACK   = '/previews/effects/bronze/man.jpg'

// ── Portraits ─────────────────────────────────────────────────────────────────

function buildPortraitsDefs(): EffectDef[] {
  return EFFECTS
    .filter(e => e.body === 'live' && !isGenderedTwin(e.id))
    .map(e => ({
      cabinetId:   'portraits' as const,
      effectId:    e.id,
      label:       e.label,
      description: e.note?.split('.')[0] ?? '',   // first sentence of note, or empty
      previewSrc:  `/previews/effects/${e.id}/man.jpg`,
      configurationSnapshot: {
        styleId: portraitStyleId(e.category),
      },
    }))
}

// ── Pets ──────────────────────────────────────────────────────────────────────

function buildPetsDefs(): EffectDef[] {
  return Object.values(PETS_35).map(e => ({
    cabinetId:   'pets' as const,
    effectId:    e.id,
    label:       e.label,
    description: '',
    previewSrc:  `/previews/pets/pets_${e.id}.jpg`,
    configurationSnapshot: {},
  }))
}

// ── Action Shot ───────────────────────────────────────────────────────────────

function buildActionDefs(): EffectDef[] {
  return ACTION_MINI_PRESETS.map(p => ({
    cabinetId:   'action' as const,
    effectId:    p.id,
    label:       p.label,
    description: '',
    previewSrc:  `/previews/effects/${p.id}/man.jpg`,
    configurationSnapshot: {},
  }))
}

// ── Combined catalog ──────────────────────────────────────────────────────────

export const EFFECT_CATALOG: EffectDef[] = [
  ...buildPortraitsDefs(),
  ...buildPetsDefs(),
  ...buildActionDefs(),
]

export function effectsForCabinet(cabinetId: CabinetId): EffectDef[] {
  return EFFECT_CATALOG.filter(e => e.cabinetId === cabinetId)
}
