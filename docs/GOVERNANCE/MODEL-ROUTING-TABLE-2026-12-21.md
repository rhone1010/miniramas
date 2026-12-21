# Production model routing: assignment table (2026-12-21)

Code: lib/v1/shared/model-routing.ts (+ model-routing-table.ts). Status `confirmed` = records agree; `ambiguous` = records conflict or are missing, and the row runs NB2.1 (the route production always used) with a logged warning until Rich decides. NB3 = google/nano-banana-3; NB2.1 = google/nano-banana-2.1.

NB3 thinking_level sent: Portraits `minimal` (Rich's Dec 19-21 Replicate tests); Groups and Pets none (the December lab runs sent none, so NB3's default, medium, applies). Replicate metadata read 2026-12-21: NB3 default thinking_level = medium; NB3 accepts no 1:4, 1:8, 4:1, 8:1 aspect ratios.

## portraits (85 effects: NB3 48, NB2.1 37, of which ambiguous 11)

| effect | model | status | basis |
|---|---|---|---|
| beaded | NB2.1 | ambiguous | no lab or manifest record (interim: current production route NB2.1) |
| bronze | NB2.1 | ambiguous | Dec 19-20 manifest holds this row for model confirmation (interim: current production route NB2.1) [manifest=NB2.1 (historical, unconfirmed); lab index=NB3; Round3 routing=NB3] |
| cast_glass | NB2.1 | ambiguous | no lab or manifest record (interim: current production route NB2.1) |
| chocolate | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| coral | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| designer_vinyl | NB2.1 | ambiguous | Dec 19-20 manifest holds this row for model confirmation (interim: current production route NB2.1) [manifest=NB2.1 (historical, unconfirmed); lab index=NB3; Round3 routing=NB3] |
| disco_king | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| disco_queen | NB2.1 | ambiguous | lab index marks NB3 as proposed, unconfirmed (interim: current production route NB2.1) [index=NB3 (proposed), routing=none] |
| driftwood_resin | NB2.1 | ambiguous | no lab or manifest record (interim: current production route NB2.1) |
| egyptian_pharaoh | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| egyptian_queen | NB2.1 | ambiguous | woman side not explicitly routed and does not match a confirmed base (interim: NB2.1) [index=NB3; base egyptian_pharaoh=NB2.1/confirmed] |
| fabulous_fifties_man | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| fabulous_fifties_woman | NB2.1 | ambiguous | lab index marks NB3 as proposed, unconfirmed (interim: current production route NB2.1) [index=NB3 (proposed), routing=none] |
| forest_guardian | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| impressionist | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| lichen_granite | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| marionettes_portrait | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| mosaic_portrait | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| neon | NB2.1 | confirmed | Dec 19-20 manifest |
| petal_sculpture | NB2.1 | confirmed | Dec 19-20 manifest |
| petrified_wood | NB2.1 | ambiguous | no lab or manifest record (interim: current production route NB2.1) |
| plushy | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| polished_gold | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| porcelain | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| retro_robot | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| roman_empress | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| roman_general | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| sand_form | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| sandstone | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| sheet_music | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| stained_glass | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| starfield | NB2.1 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB3)] |
| tidewood | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ukiyo_e | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| victorian_woman | NB2.1 | ambiguous | lab index marks NB3 as proposed, unconfirmed (interim: current production route NB2.1) [index=NB3 (proposed), routing=none] |
| viking_shieldmaiden | NB2.1 | ambiguous | lab index marks NB3 as proposed, unconfirmed (interim: current production route NB2.1) [index=NB3 (proposed), routing=none] |
| watercolour | NB2.1 | confirmed | Dec 19-20 manifest |
| action_figure | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| art_deco | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| art_nouveau | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| balloon_face | NB3 | confirmed | Dec 19-20 manifest |
| charcoal_chalk | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| clockwork | NB3 | confirmed | Dec 19-20 manifest |
| crystallized | NB3 | confirmed | Dec 19-20 manifest |
| cubism | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| daguerreotype | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| deco_twenties | NB3 | confirmed | Dec 19-20 manifest |
| deco_twenties_woman | NB3 | confirmed | Dec 19-20 manifest |
| dragon_skin | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ebony | NB3 | confirmed | Dec 19-20 manifest |
| elizabethan | NB3 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB2.1)] |
| elizabethan_woman | NB3 | confirmed | Dec 19-20 manifest |
| fire_face | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| folded_book | NB3 | confirmed | Dec 19-20 manifest [supersedes Dec 14 lab index (NB2.1)] |
| ice | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| iron | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| jade | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| linocut | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| magic_energy | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| mercury | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| mini_figure | NB3 | confirmed | Dec 19-20 manifest |
| nesting_dolls_portrait | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| oil_impasto | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| origami | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| paper_puppets_portrait | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| pencil_sketch | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| persian_court | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| persian_court_woman | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree [inherits persian_court] |
| quilted | NB3 | confirmed | Dec 19-20 manifest |
| reclaimed_bronze | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| renaissance | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| renaissance_woman | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree [inherits renaissance] |
| rosie_the_riveter | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree [inherits wwii_soldier] |
| samurai | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| samurai_woman | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree [inherits samurai] |
| sea_glass | NB3 | confirmed | Dec 19-20 manifest |
| southern_belle | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree [inherits union_soldier] |
| stone | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| tin_windup_portrait | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| union_soldier | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| victorian | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| viking_warrior | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| wild_west | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| wild_west_woman | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree [inherits wild_west] |
| wwii_soldier | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |

## groups (48 effects: NB3 11, NB2.1 37, of which ambiguous 17)

| effect | model | status | basis |
|---|---|---|---|
| action_figures | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| art_deco | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| art_nouveau | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| art_nouveau_faces | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| balloon | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| bronze | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| carved | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| charcoal_faces | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| chocolate | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| colored_pencil | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| colored_pencil_faces | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| designer_vinyl | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| driftwood_resin | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| family_mosaic | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| gold | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| impasto_faces | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB3, Round3 model-routing=NB2.1] |
| impressionist | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB3, Round3 model-routing=NB2.1] |
| impressionist_faces | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB3, Round3 model-routing=NB2.1] |
| jade | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| layered_paper | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB3, Round3 model-routing=NB2.1] |
| lichen_granite | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB3, Round3 model-routing=NB2.1] |
| linocut | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| marionettes | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| mosaic_faces | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| neon | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| petal | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| porcelain | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| silver | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| stained_glass | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| stained_glass_faces | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| stone | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| tin_windup | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| ukiyo_e | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ukiyo_faces | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| watercolor | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| watercolor_faces | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| wax | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| clockwork | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ice | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| layered_paper_faces | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| nesting_dolls | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| origami | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| paper_puppets | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| plushy | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| quilted | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| retro_robot | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| sea_glass | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| sheet_music | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |

## pets (36 effects: NB3 12, NB2.1 24, of which ambiguous 17)

| effect | model | status | basis |
|---|---|---|---|
| action_figure | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| alabaster | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| art_deco | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| art_nouveau | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| bronze | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| clown | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| cubism | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| deco_twenties | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB3, Round3 model-routing=NB2.1] |
| designer_vinyl | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| driftwood_resin | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ice | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| jade | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| mosaic_portrait | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| neon | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| oil_impasto | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB3, Round3 model-routing=NB2.1] |
| pencil_sketch | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| polished_gold | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| porcelain | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| quilted | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| sheet_music | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB3, Round3 model-routing=NB2.1] |
| stained_glass | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| stone | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ukiyo_e | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| watercolour | NB2.1 | ambiguous | lab sources disagree (interim: current production route NB2.1) [approved-prompts index=NB2.1, Round3 model-routing=NB3] |
| clockwork | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ebony | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| elizabethan | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| impressionist | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| iron | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| origami | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| persian_court | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| plushy | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| retro_robot | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| samurai | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| sea_glass | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| victorian | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |

## Totals

NB3 71, NB2.1 98 (45 of them ambiguous interim rows). Total effects 169.
