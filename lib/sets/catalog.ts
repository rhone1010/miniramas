// lib/sets/catalog.ts
// The founding Sets as data, from the approved achievement matrix (2026-12-07). A set edition counts ONLY the effect ids listed under `families`.
// 27 independently earnable achievements: nine concepts with a Series edition each (Timekeeper: Portraits and Pets only) and the one cross-Series Triple Crown.
import { OFFERED_EFFECTS } from './effects'

export type SetSeries = 'portraits' | 'pets' | 'groups'
export type EditionKey = SetSeries | 'cross'
export const SERIES: SetSeries[] = ['portraits', 'pets', 'groups']

/** One qualifying slot. Several ids in a family count once (variants of the same effect). */
export interface Family { key: string; concept: string; ids: string[]; confirm?: string }
/** Kept so older readers still compile; nothing is proposed any more. */
export interface Proposal { concept: string; ids: string[]; note: string }
export type EditionStatus = 'ready' | 'needs_approval' | 'not_offered'
export interface Edition { edition: EditionKey; status: EditionStatus; required: number; families: Family[]; proposals: Proposal[] }
export interface SetDefinition { id: string; name: string; line: string; enamel: string; editions: Edition[] }

const f = (concept: string, ids: string | string[]): Family => {
  const list = Array.isArray(ids) ? ids : [ids]
  return { key: list[0], concept, ids: list }
}
const ready = (edition: EditionKey, families: Family[], required = families.length): Edition => ({ edition, status: 'ready', required, families, proposals: [] })

const same = (ids: string[]) => ids.map(id => f(id, id))
/** Master Curator: any five distinct Artists Studio effects of the Series, straight from what the Studio offers. */
const studio = (series: 'portraits' | 'pets') =>
  same(Object.keys(OFFERED_EFFECTS).filter(k => k.startsWith(series + ':') && OFFERED_EFFECTS[k].world === 'artists-studio').map(k => k.slice(series.length + 1)))

const GLASS_STAINED = f('Stained Glass', ['stained_glass', 'stained_glass_faces'])

export const SETS: SetDefinition[] = [
  { id: 'mineralogist', name: 'Mineralogist', line: 'Collect artwork carved from the earth.', enamel: '#2f6b57', editions: [
    ready('portraits', [f('Jade', 'jade'), f('Quartzite', 'stone'), f('Crystallized', 'crystallized')]),
    ready('pets', [f('Jade', 'jade'), f('Stone', 'stone'), f('Alabaster', 'alabaster')]),
    ready('groups', [f('Jade', 'jade'), f('Stone', 'stone'), f('Lichen Granite', 'lichen_granite')]),
  ] },
  { id: 'glassmaker', name: 'Glassmaker', line: 'Gather works of glass and colour.', enamel: '#1f5f7a', editions: [
    ready('portraits', [f('Sea Glass', 'sea_glass'), f('Stained Glass', 'stained_glass'), f('Mosaic', 'mosaic_portrait')]),
    ready('pets', [f('Sea Glass', 'sea_glass'), f('Stained Glass', 'stained_glass'), f('Mosaic', 'mosaic_portrait')]),
    ready('groups', [f('Sea Glass', 'sea_glass'), GLASS_STAINED, f('Family Mosaic', 'family_mosaic')]),
  ] },
  { id: 'paper-alchemist', name: 'Paper Alchemist', line: 'Turn paper into something remarkable.', enamel: '#8a6a43', editions: [
    ready('portraits', [f('Sheet Music', 'sheet_music'), f('Folded Book', 'folded_book'), f('Origami', 'origami')]),
    ready('pets', [f('Sheet Music', 'sheet_music'), f('Origami', 'origami')]),
    ready('groups', [f('Sheet Music', 'sheet_music'), f('Layered Paper', 'layered_paper'), f('Origami', 'origami')]),
  ] },
  { id: 'metallurgist', name: 'Metallurgist', line: 'Master the noble metals.', enamel: '#6b3f2a', editions: [
    ready('portraits', [f('Gold', 'polished_gold'), f('Bronze', 'bronze'), f('Iron', 'iron')]),
    ready('pets', [f('Gold', 'polished_gold'), f('Bronze', 'bronze'), f('Iron', 'iron')]),
    ready('groups', [f('Gold', 'gold'), f('Bronze', 'bronze'), f('Silver', 'silver')]),
  ] },
  { id: 'naturalist', name: 'Naturalist', line: 'Discover art grown by nature.', enamel: '#3f5a24', editions: [
    ready('portraits', [f('Living Reef', 'coral'), f('Petal Sculpture', 'petal_sculpture'), f('Lichen Granite', 'lichen_granite'), f('Forest Guardian', 'forest_guardian')]),
    ready('pets', [f('Driftwood & Resin', 'driftwood_resin'), f('Ebony', 'ebony')]),
    ready('groups', [f('Petal Sculpture', 'petal'), f('Lichen Granite', 'lichen_granite'), f('Driftwood & Resin', 'driftwood_resin'), f('Carved', 'carved')]),
  ] },
  { id: 'illuminator', name: 'Illuminator', line: 'Collect the works that catch the light.', enamel: '#4b2f6b', editions: [
    ready('portraits', [f('Neon', 'neon'), f('Sea Glass', 'sea_glass'), f('Stained Glass', 'stained_glass'), f('Mosaic', 'mosaic_portrait')]),
    ready('pets', [f('Neon', 'neon'), f('Sea Glass', 'sea_glass'), f('Stained Glass', 'stained_glass'), f('Mosaic', 'mosaic_portrait')]),
    ready('groups', [f('Neon', 'neon'), f('Sea Glass', 'sea_glass'), GLASS_STAINED, f('Family Mosaic', 'family_mosaic')]),
  ] },
  { id: 'timekeeper', name: 'Timekeeper', line: 'Travel through five ages.', enamel: '#1f2f5a', editions: [
    ready('portraits', [f('Egyptian', 'egyptian_pharaoh'), f('Roman', 'roman_general'), f('Viking', 'viking_warrior'), f('Renaissance', 'renaissance'), f('Victorian', 'victorian')]),
    ready('pets', [f('Victorian', 'victorian'), f('Elizabethan', 'elizabethan'), f('Persian Court', 'persian_court'), f('Deco Twenties', 'deco_twenties'), f('Samurai', 'samurai')]),
  ] },
  { id: 'inventor', name: 'Inventor', line: 'Build a cabinet of mechanical wonders.', enamel: '#7a3320', editions: [
    ready('portraits', [f('Clockwork', 'clockwork'), f('Atomic Age Robot', 'retro_robot'), f('Action Figure', 'action_figure'), f('Vinyl Figure', 'designer_vinyl')]),
    ready('pets', [f('Clockwork', 'clockwork'), f('Retro Robot', 'retro_robot'), f('Action Figure', 'action_figure'), f('Designer Vinyl', 'designer_vinyl')]),
    ready('groups', [f('Clockwork', 'clockwork'), f('Atomic-Age Robot', 'retro_robot'), f('Action Figures', 'action_figures'), f('Designer Vinyl', 'designer_vinyl')]),
  ] },
  { id: 'master-curator', name: 'Master Curator', line: 'Choose any five works from the Artists Studio.', enamel: '#6b1f33', editions: [
    ready('portraits', studio('portraits'), 5),
    ready('pets', studio('pets'), 5),
    ready('groups', [
      f('Art Nouveau', ['art_nouveau', 'art_nouveau_faces']), f('Impressionist', ['impressionist', 'impressionist_faces']), f('Watercolor', ['watercolor', 'watercolor_faces']),
      f('Ukiyo-e', ['ukiyo_e', 'ukiyo_faces']), f('Colored Pencil', ['colored_pencil', 'colored_pencil_faces']), f('Layered Paper', ['layered_paper', 'layered_paper_faces']),
      ...same(['charcoal_faces', 'impasto_faces', 'mosaic_faces', 'family_mosaic', 'quilted', 'origami', 'sheet_music', 'linocut', 'art_deco']),
    ], 5),
  ] },
  { id: 'triple-crown', name: 'Triple Crown', line: 'Complete one creation in each of Portraits, Pets and Groups.', enamel: '#7a5a14', editions: [
    ready('cross', [f('Any Portraits effect', 'portraits'), f('Any Pets effect', 'pets'), f('Any Groups effect', 'groups')]),
  ] },
]

export const EDITION_COUNT = SETS.reduce((n, s) => n + s.editions.length, 0)
