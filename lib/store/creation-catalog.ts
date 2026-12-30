// lib/store/creation-catalog.ts
//
// Static effect catalog for the Rev 16 mixed-cabinet creation basket UI.
//
// Each EffectDef maps to one creation_basket_line:
//   effectId              → creation_basket_lines.effect_id
//   configurationSnapshot → creation_basket_lines.configuration_snapshot
//
// Preview images are served from /public/previews/effects/<effectId>/man.jpg
// or the cabinet-specific path set in previewSrc.
//
// Add new effects here as cabinets are onboarded; this file is the single
// source of truth for what the picker shows.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

export type CabinetId = 'portraits' | 'pets' | 'action'

export interface EffectDef {
  cabinetId:              CabinetId
  effectId:               string
  label:                  string
  description:            string
  previewSrc:             string   // path relative to Next.js public dir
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

// ── Effect catalog ─────────────────────────────────────────────────────────────

export const EFFECT_CATALOG: EffectDef[] = [
  // ── Portraits (style_id carried in configurationSnapshot) ──────────────────
  {
    cabinetId:   'portraits',
    effectId:    'bronze',
    label:       'Bronze',
    description: 'Cast in polished bronze',
    previewSrc:  '/previews/effects/bronze/man.jpg',
    configurationSnapshot: { styleId: 'realistic' },
  },
  {
    cabinetId:   'portraits',
    effectId:    'stained_glass',
    label:       'Stained Glass',
    description: 'Rendered in cathedral glass',
    previewSrc:  '/previews/effects/stained_glass/man.jpg',
    configurationSnapshot: { styleId: 'realistic' },
  },
  {
    cabinetId:   'portraits',
    effectId:    'clockwork',
    label:       'Clockwork',
    description: 'Intricate brass mechanisms',
    previewSrc:  '/previews/effects/clockwork/man.jpg',
    configurationSnapshot: { styleId: 'realistic' },
  },
  {
    cabinetId:   'portraits',
    effectId:    'folded_book',
    label:       'Folded Book',
    description: 'Sculpted from folded pages',
    previewSrc:  '/previews/effects/folded_book/man.jpg',
    configurationSnapshot: { styleId: 'realistic' },
  },
  {
    cabinetId:   'portraits',
    effectId:    'impressionist',
    label:       'Impressionist',
    description: 'Painterly impressionist style',
    previewSrc:  '/previews/effects/impressionist/man.jpg',
    configurationSnapshot: { styleId: 'artists_gallery' },
  },
  {
    cabinetId:   'portraits',
    effectId:    'watercolour',
    label:       'Watercolour',
    description: 'Delicate watercolour painting',
    previewSrc:  '/previews/effects/watercolour/man.jpg',
    configurationSnapshot: { styleId: 'artists_gallery' },
  },

  // ── Pets ──────────────────────────────────────────────────────────────────
  {
    cabinetId:   'pets',
    effectId:    'bronze',
    label:       'Bronze',
    description: 'Cast in polished bronze',
    previewSrc:  '/previews/pets/pets_bronze.jpg',
    configurationSnapshot: {},
  },
  {
    cabinetId:   'pets',
    effectId:    'ceramic',
    label:       'Ceramic',
    description: 'Hand-painted glazed ceramic',
    previewSrc:  '/previews/pets/pets_art_deco.jpg',
    configurationSnapshot: {},
  },
  {
    cabinetId:   'pets',
    effectId:    'plushy',
    label:       'Plushy',
    description: 'Soft collectible plush figure',
    previewSrc:  '/previews/pets/pets_action_figure.jpg',
    configurationSnapshot: {},
  },
  {
    cabinetId:   'pets',
    effectId:    'alabaster',
    label:       'Alabaster',
    description: 'Smooth carved alabaster stone',
    previewSrc:  '/previews/pets/pets_alabaster.jpg',
    configurationSnapshot: {},
  },
  {
    cabinetId:   'pets',
    effectId:    'stone',
    label:       'Stone',
    description: 'Weathered carved stone',
    previewSrc:  '/previews/pets/pets_art_nouveau.jpg',
    configurationSnapshot: {},
  },

  // ── Action Shot ───────────────────────────────────────────────────────────
  {
    cabinetId:   'action',
    effectId:    'bronze',
    label:       'Bronze',
    description: 'Cast bronze action figures',
    previewSrc:  '/previews/effects/bronze/man.jpg',
    configurationSnapshot: {},
  },
  {
    cabinetId:   'action',
    effectId:    'iron',
    label:       'Iron',
    description: 'Forged iron figures',
    previewSrc:  '/previews/effects/iron/man.jpg',
    configurationSnapshot: {},
  },
  {
    cabinetId:   'action',
    effectId:    'stained_glass',
    label:       'Stained Glass',
    description: 'Stained glass figures',
    previewSrc:  '/previews/effects/stained_glass/man.jpg',
    configurationSnapshot: {},
  },
  {
    cabinetId:   'action',
    effectId:    'charcoal_chalk',
    label:       'Charcoal',
    description: 'Charcoal and chalk sketch',
    previewSrc:  '/previews/effects/charcoal_chalk/man.jpg',
    configurationSnapshot: {},
  },
]

export function effectsForCabinet(cabinetId: CabinetId): EffectDef[] {
  return EFFECT_CATALOG.filter(e => e.cabinetId === cabinetId)
}
