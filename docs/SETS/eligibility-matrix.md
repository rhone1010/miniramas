# Founding Sets: eligibility matrix

Generated from `lib/sets/catalog.ts` by `scripts/emit-sets-matrix.ts`. Every effect id is checked against the server registries by `lib/sets/sets.test.ts`.

## Summary (filled slots / required)

| Set | Portraits | Pets | Groups |
|---|---|---|---|
| Mineralogist | Needs your approval (2/3) | Needs your approval (2/3) | Needs your approval (2/3) |
| Glassmaker | Ready (3/3) | Ready (3/3) | Ready (3/3) |
| Paper Alchemist | Needs your approval (2/3) | Needs your approval (2/3) | Ready (3/3) |
| Metallurgist | Ready (3/3) | Ready (3/3) | Needs your approval (2/3) |
| Naturalist | Ready (4/4) | Not offered (0/4) | Needs your approval (2/4) |
| Illuminator | Ready (4/4) | Ready (4/4) | Ready (4/4) |
| Timekeeper | Ready (5/5) | Needs your approval (1/5) | Not offered (0/5) |
| Inventor | Ready (4/4) | Ready (4/4) | Ready (4/4) |
| Master Curator | Ready (5/5) | Ready (5/5) | Ready (5/5) |

Triple Crown is cross-Series: one finished artwork in each of Portraits, Pets and Groups. Ready.

## Rules proposed for approval

1. A set requires every listed concept. Master Curator requires any five; Triple Crown any one artwork per Series.
2. Only finished artwork counts. Free-beta artwork counts too.
3. Portrait man and woman variants are one effect.
4. In Groups, Master Curator treats a style and its faces layout as one effect.
5. An edition that is not Ready shows its collected effects but cannot be completed.
6. A badge, once earned, is kept.

## Mineralogist

**Portraits** · Needs your approval · needs 3
- Jade: Carved Jade (`jade`) — Labelled "Carved Jade"; confirm
- Stone: Quartzite (`stone`) — Labelled "Quartzite"; confirm
- _Proposal, not counted_ · Third mineral effect: Crystallized (`crystallized`) or Sandstone (`sandstone`). Choose one.

**Pets** · Needs your approval · needs 3
- Jade: Carved Jade (`jade`) — Labelled "Carved Jade"; confirm
- Stone: Stone (`stone`)
- _Proposal, not counted_ · Third mineral effect: Alabaster (`alabaster`). Alabaster is the one further mineral offered for Pets.

**Groups** · Needs your approval · needs 3
- Jade: Jade (`jade`) — Labelled "Jade"; confirm
- Stone: Stone (`stone`)
- _Proposal, not counted_ · Third mineral effect: Lichen Granite (`lichen_granite`) or Carved (`carved`). Choose one.

## Glassmaker

**Portraits** · Ready · needs 3
- Sea Glass: Sea Glass (`sea_glass`)
- Stained Glass: Stained Glass (`stained_glass`)
- Mosaic: Mosaic (`mosaic_portrait`)

**Pets** · Ready · needs 3
- Sea Glass: Sea Glass (`sea_glass`)
- Stained Glass: Stained Glass (`stained_glass`)
- Mosaic: Mosaic (`mosaic_portrait`)

**Groups** · Ready · needs 3
- Sea Glass: Sea Glass (`sea_glass`)
- Stained Glass: Stained Glass (`stained_glass`)
- Mosaic: Mosaic (`mosaic_faces`)
- _Proposal, not counted_ · Stained Glass (faces layout): Stained Glass (`stained_glass_faces`). Same name as Stained Glass; approve to count it in the same slot.
- _Proposal, not counted_ · Family Mosaic: Family Mosaic (`family_mosaic`). Approve to count it in the Mosaic slot.

## Paper Alchemist

**Portraits** · Needs your approval · needs 3
- Sheet Music: Sheet Music (`sheet_music`)
- Origami: Origami (`origami`)
- _Proposal, not counted_ · Layered Paper: Folded Book (`folded_book`). Portraits has no Layered Paper effect.

**Pets** · Needs your approval · needs 3
- Sheet Music: Sheet Music (`sheet_music`)
- Origami: Origami (`origami`)
- _Proposal, not counted_ · Layered Paper: no candidate. Pets has no other paper effect. Option: a two-effect edition.

**Groups** · Ready · needs 3
- Sheet Music: Sheet Music (`sheet_music`)
- Layered Paper: Layered Paper (`layered_paper`)
- Origami: Origami (`origami`)
- _Proposal, not counted_ · Layered Paper (faces layout): Layered Paper Portraits (`layered_paper_faces`). Approve to count it in the Layered Paper slot.

## Metallurgist

**Portraits** · Ready · needs 3
- Gold: Polished Gold (`polished_gold`) — Labelled "Polished Gold"; confirm
- Bronze: Bronze (`bronze`)
- Iron: Iron (`iron`)

**Pets** · Ready · needs 3
- Gold: Polished Gold (`polished_gold`) — Labelled "Polished Gold"; confirm
- Bronze: Bronze (`bronze`)
- Iron: Iron (`iron`)

**Groups** · Needs your approval · needs 3
- Gold: Gold (`gold`)
- Bronze: Bronze (`bronze`)
- _Proposal, not counted_ · Iron: Silver (`silver`). Groups has no Iron effect.

## Naturalist

**Portraits** · Ready · needs 4
- Coral: Living Reef (`coral`) — Labelled "Living Reef"; confirm
- Petal Sculpture: Petal Sculpture (`petal_sculpture`)
- Lichen Granite: Lichen Granite (`lichen_granite`)
- Forest Guardian: Forest Guardian (`forest_guardian`)

**Pets** · Not offered · needs 4
- _Proposal, not counted_ · Natural effects: Driftwood & Resin (`driftwood_resin`). Pets offers none of the four. Only one candidate exists, so no Pets edition is proposed yet.

**Groups** · Needs your approval · needs 4
- Petal Sculpture: Petal Sculpture (`petal`)
- Lichen Granite: Lichen Granite (`lichen_granite`)
- _Proposal, not counted_ · Coral: Driftwood & Resin (`driftwood_resin`). Groups has no Coral effect.
- _Proposal, not counted_ · Forest Guardian: no candidate. No Groups candidate. Option: a three-effect edition.

## Illuminator

**Portraits** · Ready · needs 4
- Neon: Neon Drawing (`neon`)
- Sea Glass: Sea Glass (`sea_glass`)
- Stained Glass: Stained Glass (`stained_glass`)
- Mosaic: Mosaic (`mosaic_portrait`)

**Pets** · Ready · needs 4
- Neon: Neon (`neon`)
- Sea Glass: Sea Glass (`sea_glass`)
- Stained Glass: Stained Glass (`stained_glass`)
- Mosaic: Mosaic (`mosaic_portrait`)

**Groups** · Ready · needs 4
- Neon: Neon (`neon`)
- Sea Glass: Sea Glass (`sea_glass`)
- Stained Glass: Stained Glass (`stained_glass`)
- Mosaic: Mosaic (`mosaic_faces`)
- _Proposal, not counted_ · Stained Glass (faces layout): Stained Glass (`stained_glass_faces`). Same name as Stained Glass; approve to count it in the same slot.
- _Proposal, not counted_ · Family Mosaic: Family Mosaic (`family_mosaic`). Approve to count it in the Mosaic slot.

## Timekeeper

**Portraits** · Ready · needs 5
- Egyptian: Ancient Egypt (`egyptian_pharaoh`) — Labelled "Ancient Egypt"; confirm
- Roman: Ancient Rome (`roman_general`) — Labelled "Ancient Rome"; confirm
- Viking: Viking Age (`viking_warrior`) — Labelled "Viking Age"; confirm
- Renaissance: Renaissance Portrait (`renaissance`)
- Victorian: Victorian Portrait (`victorian`)

**Pets** · Needs your approval · needs 5
- Victorian: Victorian (`victorian`)
- _Proposal, not counted_ · Egyptian: Elizabethan (`elizabethan`). Not offered for Pets.
- _Proposal, not counted_ · Roman: Persian Court (`persian_court`). Not offered for Pets.
- _Proposal, not counted_ · Viking: Samurai (`samurai`). Not offered for Pets.
- _Proposal, not counted_ · Renaissance: Deco Twenties (`deco_twenties`). Not offered for Pets.

**Groups** · Not offered · needs 5
- _Proposal, not counted_ · Five ages: no candidate. Groups has no Ages Past World. No Groups edition is proposed.

## Inventor

**Portraits** · Ready · needs 4
- Clockwork: Clockwork (`clockwork`)
- Retro Robot: Atomic Age Robot (`retro_robot`) — Labelled "Atomic Age Robot"; confirm
- Action Figure: Action Figure (`action_figure`)
- Designer Vinyl: Vinyl Figure (`designer_vinyl`) — Labelled "Vinyl Figure"; confirm

**Pets** · Ready · needs 4
- Clockwork: Clockwork (`clockwork`)
- Retro Robot: Retro Robot (`retro_robot`)
- Action Figure: Action Figure (`action_figure`)
- Designer Vinyl: Designer Vinyl (`designer_vinyl`)

**Groups** · Ready · needs 4
- Clockwork: Clockwork (`clockwork`)
- Retro Robot: Atomic-Age Robot (`retro_robot`) — Labelled "Atomic-Age Robot"; confirm
- Action Figure: Action Figures (`action_figures`)
- Designer Vinyl: Designer Vinyl (`designer_vinyl`)

## Master Curator

**Portraits** · Ready · needs 5
- Any 5 of 15 Artists Studio effects: Mosaic (`mosaic_portrait`), Quilted (`quilted`), Origami (`origami`), Impressionist (`impressionist`), Watercolour (`watercolour`), Charcoal & Chalk (`charcoal_chalk`), Sheet Music (`sheet_music`), Pencil Sketch (`pencil_sketch`), Oil Impasto (`oil_impasto`), Linocut (`linocut`), Folded Book (`folded_book`), Ukiyo E (`ukiyo_e`), Cubism (`cubism`), Art Deco (`art_deco`), Art Nouveau (`art_nouveau`)

**Pets** · Ready · needs 5
- Any 5 of 12 Artists Studio effects: Mosaic (`mosaic_portrait`), Origami (`origami`), Sheet Music (`sheet_music`), Quilted (`quilted`), Pencil Sketch (`pencil_sketch`), Impressionist (`impressionist`), Impasto Oil (`oil_impasto`), Cubism (`cubism`), Art Nouveau (`art_nouveau`), Ukiyo-e (`ukiyo_e`), Watercolour (`watercolour`), Art Deco (`art_deco`)

**Groups** · Ready · needs 5
- Any 5 of 15 Artists Studio effects: Art Nouveau (`art_nouveau`) or Art Nouveau (`art_nouveau_faces`), Impressionist (`impressionist`) or Impressionist Portraits (`impressionist_faces`), Watercolor (`watercolor`) or Watercolor Portraits (`watercolor_faces`), Ukiyo-e (`ukiyo_e`) or Ukiyo-e Portraits (`ukiyo_faces`), Colored Pencil (`colored_pencil`) or Colored Pencil Portraits (`colored_pencil_faces`), Layered Paper (`layered_paper`) or Layered Paper Portraits (`layered_paper_faces`), Charcoal Portraits (`charcoal_faces`), Oil Impasto (`impasto_faces`), Mosaic (`mosaic_faces`), Family Mosaic (`family_mosaic`), Quilted (`quilted`), Origami (`origami`), Sheet Music (`sheet_music`), Linocut (`linocut`), Art Deco (`art_deco`)
