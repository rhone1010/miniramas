// lib/sets/catalog.ts
// The founding Sets as data. A set edition counts ONLY the effect ids listed under `families`.
// Anything the owner has not approved sits under `proposals` and counts for nothing.

export type SetSeries = 'portraits' | 'pets' | 'groups'
export type EditionKey = SetSeries | 'cross'
export const SERIES: SetSeries[] = ['portraits', 'pets', 'groups']

/** One qualifying slot. Several ids in a family count once (variants of the same effect). */
export interface Family { key: string; concept: string; ids: string[]; confirm?: string }
export interface Proposal { concept: string; ids: string[]; note: string }
/** ready: every slot can be filled today. needs_approval: some concept has no approved effect. not_offered: nothing qualifies. */
export type EditionStatus = 'ready' | 'needs_approval' | 'not_offered'
export interface Edition { edition: EditionKey; status: EditionStatus; required: number; families: Family[]; proposals: Proposal[] }
export interface SetDefinition { id: string; name: string; line: string; enamel: string; editions: Edition[] }

const f = (concept: string, ids: string | string[], confirm?: string): Family => {
  const list = Array.isArray(ids) ? ids : [ids]
  return { key: list[0], concept, ids: list, ...(confirm ? { confirm } : {}) }
}
const p = (concept: string, ids: string[], note: string): Proposal => ({ concept, ids, note })

/** An edition that needs every named concept: required = filled slots + concepts still awaiting an approved effect. */
function all(edition: SetSeries, families: Family[], proposals: Proposal[] = [], missing = proposals.length): Edition {
  const required = families.length + missing
  const status: EditionStatus = families.length === 0 ? 'not_offered' : missing ? 'needs_approval' : 'ready'
  return { edition, status, required, families, proposals }
}

const curator = (edition: SetSeries, families: Family[]): Edition => ({ edition, status: 'ready', required: 5, families, proposals: [] })
const same = (ids: string[]) => ids.map(id => f(id, id))

const mineral = (series: SetSeries, jade: string, stone: string, stoneNote: string | undefined, third: string[], note: string) =>
  all(series, [f('Jade', jade, 'Labelled "' + (series === 'groups' ? 'Jade' : 'Carved Jade') + '"'), f('Stone', stone, stoneNote)], [p('Third mineral effect', third, note)])

const illuminator = (series: SetSeries, mosaic: Family, extra: Proposal[] = []): Edition =>
  ({ ...all(series, [f('Neon', 'neon'), f('Sea Glass', 'sea_glass'), f('Stained Glass', 'stained_glass'), mosaic]), proposals: extra })

const GROUPS_STAINED = p('Stained Glass (faces layout)', ['stained_glass_faces'], 'Same name as Stained Glass; approve to count it in the same slot.')
const GROUPS_FAMILY_MOSAIC = p('Family Mosaic', ['family_mosaic'], 'Approve to count it in the Mosaic slot.')

export const SETS: SetDefinition[] = [
  { id: 'mineralogist', name: 'Mineralogist', line: 'Collect artwork carved from the earth.', enamel: '#2f6b57', editions: [
    mineral('portraits', 'jade', 'stone', 'Labelled "Quartzite"', ['crystallized', 'sandstone'], 'Choose one.'),
    mineral('pets', 'jade', 'stone', undefined, ['alabaster'], 'Alabaster is the one further mineral offered for Pets.'),
    mineral('groups', 'jade', 'stone', undefined, ['lichen_granite', 'carved'], 'Choose one.'),
  ] },
  { id: 'glassmaker', name: 'Glassmaker', line: 'Gather works of glass and colour.', enamel: '#1f5f7a', editions: [
    all('portraits', [f('Sea Glass', 'sea_glass'), f('Stained Glass', 'stained_glass'), f('Mosaic', 'mosaic_portrait')]),
    all('pets', [f('Sea Glass', 'sea_glass'), f('Stained Glass', 'stained_glass'), f('Mosaic', 'mosaic_portrait')]),
    { ...all('groups', [f('Sea Glass', 'sea_glass'), f('Stained Glass', 'stained_glass'), f('Mosaic', 'mosaic_faces')]), proposals: [GROUPS_STAINED, GROUPS_FAMILY_MOSAIC] },
  ] },
  { id: 'paper-alchemist', name: 'Paper Alchemist', line: 'Turn paper into something remarkable.', enamel: '#8a6a43', editions: [
    all('portraits', [f('Sheet Music', 'sheet_music'), f('Origami', 'origami')], [p('Layered Paper', ['folded_book'], 'Portraits has no Layered Paper effect.')]),
    all('pets', [f('Sheet Music', 'sheet_music'), f('Origami', 'origami')], [p('Layered Paper', [], 'Pets has no other paper effect. Option: a two-effect edition.')]),
    { ...all('groups', [f('Sheet Music', 'sheet_music'), f('Layered Paper', 'layered_paper'), f('Origami', 'origami')]), proposals: [p('Layered Paper (faces layout)', ['layered_paper_faces'], 'Approve to count it in the Layered Paper slot.')] },
  ] },
  { id: 'metallurgist', name: 'Metallurgist', line: 'Master the noble metals.', enamel: '#6b3f2a', editions: [
    all('portraits', [f('Gold', 'polished_gold', 'Labelled "Polished Gold"'), f('Bronze', 'bronze'), f('Iron', 'iron')]),
    all('pets', [f('Gold', 'polished_gold', 'Labelled "Polished Gold"'), f('Bronze', 'bronze'), f('Iron', 'iron')]),
    all('groups', [f('Gold', 'gold'), f('Bronze', 'bronze')], [p('Iron', ['silver'], 'Groups has no Iron effect.')]),
  ] },
  { id: 'naturalist', name: 'Naturalist', line: 'Discover art grown by nature.', enamel: '#3f5a24', editions: [
    all('portraits', [f('Coral', 'coral', 'Labelled "Living Reef"'), f('Petal Sculpture', 'petal_sculpture'), f('Lichen Granite', 'lichen_granite'), f('Forest Guardian', 'forest_guardian')]),
    all('pets', [], [p('Natural effects', ['driftwood_resin'], 'Pets offers none of the four. Only one candidate exists, so no Pets edition is proposed yet.')], 4),
    all('groups', [f('Petal Sculpture', 'petal'), f('Lichen Granite', 'lichen_granite')], [p('Coral', ['driftwood_resin'], 'Groups has no Coral effect.'), p('Forest Guardian', [], 'No Groups candidate. Option: a three-effect edition.')]),
  ] },
  { id: 'illuminator', name: 'Illuminator', line: 'Collect the works that catch the light.', enamel: '#4b2f6b', editions: [
    illuminator('portraits', f('Mosaic', 'mosaic_portrait')),
    illuminator('pets', f('Mosaic', 'mosaic_portrait')),
    illuminator('groups', f('Mosaic', 'mosaic_faces'), [GROUPS_STAINED, GROUPS_FAMILY_MOSAIC]),
  ] },
  { id: 'timekeeper', name: 'Timekeeper', line: 'Travel through five ages.', enamel: '#1f2f5a', editions: [
    all('portraits', [f('Egyptian', 'egyptian_pharaoh', 'Labelled "Ancient Egypt"'), f('Roman', 'roman_general', 'Labelled "Ancient Rome"'), f('Viking', 'viking_warrior', 'Labelled "Viking Age"'), f('Renaissance', 'renaissance'), f('Victorian', 'victorian')]),
    all('pets', [f('Victorian', 'victorian')], [p('Egyptian', ['elizabethan'], 'Not offered for Pets.'), p('Roman', ['persian_court'], 'Not offered for Pets.'), p('Viking', ['samurai'], 'Not offered for Pets.'), p('Renaissance', ['deco_twenties'], 'Not offered for Pets.')]),
    all('groups', [], [p('Five ages', [], 'Groups has no Ages Past World. No Groups edition is proposed.')], 5),
  ] },
  { id: 'inventor', name: 'Inventor', line: 'Build a cabinet of mechanical wonders.', enamel: '#7a3320', editions: [
    all('portraits', [f('Clockwork', 'clockwork'), f('Retro Robot', 'retro_robot', 'Labelled "Atomic Age Robot"'), f('Action Figure', 'action_figure'), f('Designer Vinyl', 'designer_vinyl', 'Labelled "Vinyl Figure"')]),
    all('pets', [f('Clockwork', 'clockwork'), f('Retro Robot', 'retro_robot'), f('Action Figure', 'action_figure'), f('Designer Vinyl', 'designer_vinyl')]),
    all('groups', [f('Clockwork', 'clockwork'), f('Retro Robot', 'retro_robot', 'Labelled "Atomic-Age Robot"'), f('Action Figure', 'action_figures'), f('Designer Vinyl', 'designer_vinyl')]),
  ] },
  { id: 'master-curator', name: 'Master Curator', line: 'Choose any five works from the Artists Studio.', enamel: '#6b1f33', editions: [
    curator('portraits', same(['mosaic_portrait', 'quilted', 'origami', 'impressionist', 'watercolour', 'charcoal_chalk', 'sheet_music', 'pencil_sketch', 'oil_impasto', 'linocut', 'folded_book', 'ukiyo_e', 'cubism', 'art_deco', 'art_nouveau'])),
    curator('pets', same(['mosaic_portrait', 'origami', 'sheet_music', 'quilted', 'pencil_sketch', 'impressionist', 'oil_impasto', 'cubism', 'art_nouveau', 'ukiyo_e', 'watercolour', 'art_deco'])),
    curator('groups', [
      f('Art Nouveau', ['art_nouveau', 'art_nouveau_faces']), f('Impressionist', ['impressionist', 'impressionist_faces']), f('Watercolor', ['watercolor', 'watercolor_faces']),
      f('Ukiyo-e', ['ukiyo_e', 'ukiyo_faces']), f('Colored Pencil', ['colored_pencil', 'colored_pencil_faces']), f('Layered Paper', ['layered_paper', 'layered_paper_faces']),
      ...same(['charcoal_faces', 'impasto_faces', 'mosaic_faces', 'family_mosaic', 'quilted', 'origami', 'sheet_music', 'linocut', 'art_deco']),
    ]),
  ] },
  { id: 'triple-crown', name: 'Triple Crown', line: 'Complete one artwork in each of Portraits, Pets and Groups.', enamel: '#7a5a14', editions: [
    { edition: 'cross', status: 'ready', required: 3, proposals: [], families: [f('Any Portraits effect', 'portraits'), f('Any Pets effect', 'pets'), f('Any Groups effect', 'groups')] },
  ] },
]
