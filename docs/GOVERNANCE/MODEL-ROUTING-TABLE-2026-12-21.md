# Model routing table, reconciled 2026-12-21

**Status: reconciliation complete.** All 169 assignments are resolved. Designer Vinyl (the last open item) was decided by Rich on 2026-12-21: NB2.1.

Supersedes the interim table of the same date (commit 721e5c56). The authoritative data is `lib/v1/shared/model-routing-table.ts`; this document records the evidence. Nothing was generated, no artwork, prompts or preview assets were changed, and nothing was deployed.

## Totals (169 effects)

| Series | Effects | NB3 | NB2.1 | Ambiguous | Retired (inert row, not offerable) |
|---|---|---|---|---|---|
| Portraits | 85 | 50 | 35 | 0 | 4 |
| Groups | 48 | 16 | 32 | 0 | 0 |
| Pets | 36 | 36 | 0 | 0 | 0 |
| **All** | **169** | **102** | **67** | **0** | **4** |

(The NB2.1 column includes the 4 retired rows, which carry NB2.1 as an inert value. No row is ambiguous.)

## How the conflicts were resolved

**Round 3 is not the authority for Groups.** `Round3-Candidates/model-routing.json` and `round3-dry-run.md` are dated 2026-12-11. Round 3 was a real execution (105 renders, $3.14, `06 - Prompts and Reports/round3-run-2026-12-11T22-02-55-924Z.md`) but it rendered the revised effect-lab prompts on the laboratory's own sample sources, not the Groups December review. The Groups December test (2026-12-14, 48 effects on real group photographs, then Round 2 for six) came three days later with its own model column; its test manifest calls the models "proposed for Groups; not validated". The 2026-12-14 review is the approval Rich gave, so the models that review actually ran are the Groups answer. The approved-prompts index (2026-12-14 11:45) was built from that run and agrees with it for all 48 effects; the Round 3 file disagrees with it for 17 effects because it is an earlier, different test. Round 2's directive lists its six models explicitly and they equal the Round 1 models.

**Evidence used for Groups:** `08 - Groups December Test/generation-log.csv` (model id, version, prediction id per effect), `Round 2/prediction-ledger.json`, and a read-only Replicate API lookup of 26 predictions (all 20 Groups effects where any record disagreed, plus the six Round 2 predictions) confirming `google/nano-banana-2.1` or `google/nano-banana-3` exactly as logged. Round 1 was 32 NB2.1 and 16 NB3, matching Rich's statement; the six Round 2 effects kept their Round 1 model.

**Pets:** Rich's decision of 2026-12-21: all 36 NB3. No request-configuration change (Pets sends no thinking_level; NB3 accepts every aspect ratio the Pets surfaces use, including the 21:9 mug panorama).

**Portraits:** the December approved manifest (2026-12-19/20) was applied first, then the evidence below for the remaining eleven.

## Previously disputed or unresolved assignments

| Effect (series) | Conflicting historical assignments | Final | Evidence and provenance | Confidence |
|---|---|---|---|---|
| art_nouveau (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction 8ja4me7tsdrmr0d2entarmfv64 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| art_nouveau_faces (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction 4e8yrqhwtdrmt0d2ents6exh2r on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| balloon (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction y9q4jb1x15rmr0d2ents54kzw0 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| charcoal_faces (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction px8v2c4nzdrmy0d2entvg2vphm on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| chocolate (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction whwrz2n3fsrmt0d2entvd9x97g on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| colored_pencil (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 2 final, approved 2026-12-14: prediction zfa3vf7h1drmy0d2eq0af9s0jg on google/nano-banana-2.1 (Round 1 used the same model: prediction 9nanncppyxrmr0d2entv53hrk8) | High |
| colored_pencil_faces (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction me0e65z57drmw0d2entrk95xe8 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| tin_windup (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction 55bpfecrwsrmr0d2envb506q38 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| impasto_faces (Groups) | Round 3 routing NB2.1; executed Dec 14 on NB3 | NB3 | Groups December Round 2 final, approved 2026-12-14: prediction qmmxqn9xq5rmy0d2eq0vf3z3pg on google/nano-banana-3 (Round 1 used the same model: prediction qhtvzdcbehrmy0d2envs0p4tyc) | High |
| impressionist (Groups) | Round 3 routing NB2.1; executed Dec 14 on NB3 | NB3 | Groups December Round 1 as approved 2026-12-14: prediction eka1ab4f9drmw0d2envtq8qf4r on google/nano-banana-3 (generation-log.csv; Replicate API confirms) | High |
| impressionist_faces (Groups) | Round 3 routing NB2.1; executed Dec 14 on NB3 | NB3 | Groups December Round 1 as approved 2026-12-14: prediction 99dmy1g9chrmy0d2enw92psveg on google/nano-banana-3 (generation-log.csv; Replicate API confirms) | High |
| layered_paper (Groups) | Round 3 routing NB2.1; executed Dec 14 on NB3 | NB3 | Groups December Round 2 final, approved 2026-12-14: prediction 81kwt84ypdrmt0d2eq39z2x54r on google/nano-banana-3 (Round 1 used the same model: prediction mb75ett69srmt0d2enwazrv2pr) | High |
| lichen_granite (Groups) | Round 3 routing NB2.1; executed Dec 14 on NB3 | NB3 | Groups December Round 1 as approved 2026-12-14: prediction m74ze7nv9hrmy0d2enw99m0a04 on google/nano-banana-3 (generation-log.csv; Replicate API confirms) | High |
| linocut (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction dwkc0kpmp9rmr0d2enw9c6nxjc on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| neon (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction eqqwnvthq9rmy0d2enws6qm52m on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| silver (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction zecf561ye1rmw0d2enxsz4mkeg on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| stained_glass (Groups) | Round 3 routing NB3; executed Dec 14 on NB2.1 | NB2.1 | Groups December Round 1 as approved 2026-12-14: prediction 6ys9403yenrmy0d2enxv7q2x30 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) | High |
| bronze (Portraits) | Dec manifest NB2.1 (unconfirmed); lab index and Round 3 routing NB3; manual tests on both | NB2.1 | Both approved December previews are byte-identical (sha256) to NB2.1 predictions 5mcx4g99mhrmt0d2jsc9k288n4 (man) and 4gedvnkgv9rmy0d2jsbrd5s0rg (woman), 2026-12-21; NB3 tried on 2026-12-19 (xxdkqbm831…, 5qg5p5f6bn…) and not selected. lab index / Round 3 routing said NB3 (2026-12-11 proposal); Dec 19-20 manifest said NB2.1 pending confirmation | High |
| designer_vinyl (Portraits) | Dec manifest NB2.1 (hold); lab index and Round 3 routing NB3; manual tests on both | NB2.1 | Rich's decision, 2026-12-21. Approved man preview is byte-identical to NB2.1 prediction n0s13v5kehrmw0d2j0rvs25cqw; approved woman preview is byte-identical to NB3 prediction 4rjv375tfhrmr0d2j0ssb5kqrc (both 2026-12-19) | Decision |
| petrified_wood (Portraits) | no record | retired | RETIRED 2026-09-15 by Rich (effect-registry body todo, not offerable); no route is ever used. inert value kept only so the table stays complete | High (moot) |
| cast_glass (Portraits) | no record | retired | RETIRED 2026-09-15 by Rich (effect-registry body todo, not offerable); no route is ever used. inert value kept only so the table stays complete | High (moot) |
| driftwood_resin (Portraits) | no record | retired | RETIRED 2026-09-15 by Rich (effect-registry body todo, not offerable); no route is ever used. inert value kept only so the table stays complete | High (moot) |
| beaded (Portraits) | no record | retired | CUT 2026-08-21 / retired by Rich (effect-registry body todo, not offerable); no route is ever used. inert value kept only so the table stays complete | High (moot) |
| victorian_woman (Portraits) | lab index NB3 "proposed, unconfirmed"; no routing entry | NB2.1 | Model test winner decided by eye 2026-12-14 (website-imagery-refresh _runner/winners.json; S1 renders V0223 NB2.1 vs V0224 NB3; later S2/S3 renders ran NB2.1). base effect victorian is NB3; the woman side was tested separately | Medium-high |
| fabulous_fifties_woman (Portraits) | lab index NB3 "proposed, unconfirmed" | NB2.1 | Model test winner decided by eye 2026-12-14 (_runner/winners.json; S1 renders V0135 NB2.1 vs V0136 NB3). lab index had listed NB3 as proposed | Medium-high |
| disco_queen (Portraits) | lab index NB3 "proposed, unconfirmed" | NB2.1 | Model test winner decided by eye 2026-12-14 (_runner/winners.json; S1 renders V0122 NB2.1 vs V0123 NB3). lab index had listed NB3 as proposed | Medium-high |
| egyptian_queen (Portraits) | lab index NB3; base egyptian_pharaoh NB2.1 | NB3 | Round 3 revised prompt actually rendered on NB3 (prediction mc76g5gy0hrmt0d2cwgb94eemg, 2026-12-11) and approved 2026-12-14 ("all three series approved"); S1 master V0130 also NB3. base effect egyptian_pharaoh is NB2.1 (separate approved row) | High |
| viking_shieldmaiden (Portraits) | lab index NB3 "proposed, unconfirmed" | NB3 | Model test winner decided by eye 2026-12-14 (_runner/winners.json; S1 renders V0225 NB2.1 vs V0226 NB3) | Medium-high |
| bronze (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| stone (Pets) | previously NB2.1 / confirmed | NB3 | Rich's final decision, 2026-12-21 | Decision |
| alabaster (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| clown (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| pencil_sketch (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| oil_impasto (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| action_figure (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| designer_vinyl (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| mosaic_portrait (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| ice (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| cubism (Pets) | previously NB2.1 / confirmed | NB3 | Rich's final decision, 2026-12-21 | Decision |
| art_nouveau (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| deco_twenties (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| stained_glass (Pets) | previously NB2.1 / confirmed | NB3 | Rich's final decision, 2026-12-21 | Decision |
| neon (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| polished_gold (Pets) | previously NB2.1 / confirmed | NB3 | Rich's final decision, 2026-12-21 | Decision |
| driftwood_resin (Pets) | previously NB2.1 / confirmed | NB3 | Rich's final decision, 2026-12-21 | Decision |
| porcelain (Pets) | previously NB2.1 / confirmed | NB3 | Rich's final decision, 2026-12-21 | Decision |
| jade (Pets) | previously NB2.1 / confirmed | NB3 | Rich's final decision, 2026-12-21 | Decision |
| art_deco (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| ukiyo_e (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| watercolour (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| sheet_music (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |
| quilted (Pets) | previously NB2.1 / ambiguous | NB3 | Rich's final decision, 2026-12-21 | Decision |

### Notes on the Portraits determinations

- **Bronze, NB2.1.** The two approved December previews (`bronze/man.jpg`, `bronze/woman.jpg`) are byte-identical (sha256) to the outputs of Replicate predictions `5mcx4g99mhrmt0d2jsc9k288n4` and `4gedvnkgv9rmy0d2jsbrd5s0rg`, both NB2.1, both 2026-12-21 02:04, run after the NB3 pair of 2026-12-19. The approved artwork therefore came from NB2.1, which also matches the manifest.
- **Designer Vinyl, NB2.1 (resolved by Rich, 2026-12-21).** The approved man preview is byte-identical to NB2.1 prediction `n0s13v5kehrmw0d2j0rvs25cqw`; the approved woman preview is byte-identical to NB3 prediction `4rjv375tfhrmr0d2j0ssb5kqrc` (both 2026-12-19, same prompt). The records could not show which model production should use, so Rich decided: NB2.1. The row is `confirmed` and no longer logs a warning.
- **Petrified Wood, Cast Glass, Driftwood & Resin, Beaded.** Retired by Rich (2026-09-15; Beaded cut 2026-08-21). Their registry rows are `body: 'todo'`, so they are not offerable and the route is never reached; the rows are kept (inert NB2.1) so the table covers every registry id. A test asserts the retirement.
- **Victorian Woman NB2.1, Fabulous Fifties Woman NB2.1, Disco Queen NB2.1, Viking Shieldmaiden NB3.** The lab plan queued an NB2.1 and an NB3 master for each of these four unrouted effects ("the winner is the master"). `10 - Website Imagery Refresh/_runner/winners.json` (2026-12-14 18:07) records the winners, labelled "decided by eye", and the later S2/S3 renders for Victorian Woman ran on NB2.1 accordingly. Confidence is medium-high rather than high because the file records the outcome but not who clicked it (the code comment calls it "Rich's rule: winner by eye").
- **Egyptian Queen, NB3.** The Round 3 revised prompt was actually rendered on NB3 (prediction `mc76g5gy0hrmt0d2cwgb94eemg`, 2026-12-11) and approved on 2026-12-14 ("all three series approved"); its S1 master also ran NB3. Its man-side base (Egyptian Pharaoh) is NB2.1 as a separate approved row.

## Full table

### Portraits (85)

| Effect | Model | Status | Source |
|---|---|---|---|
| action_figure | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| art_deco | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| art_nouveau | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| balloon_face | NB3 | confirmed | Dec 19-20 manifest |
| beaded | NB2.1 | retired | CUT 2026-08-21 / retired by Rich (effect-registry body todo, not offerable); no route is ever used (inert value kept only so the table stays complete) |
| bronze | NB2.1 | confirmed | Both approved December previews are byte-identical (sha256) to NB2.1 predictions 5mcx4g99mhrmt0d2jsc9k288n4 (man) and 4gedvnkgv9rmy0d2jsbrd5s0rg (woman), 2026-12-21; NB3 tried on 2026-12-19 (xxdkqbm831…, 5qg5p5f6bn…) and not selected (lab index / Round 3 routing said NB3 (2026-12-11 proposal); Dec 19-20 manifest said NB2.1 pending confirmation) |
| cast_glass | NB2.1 | retired | RETIRED 2026-09-15 by Rich (effect-registry body todo, not offerable); no route is ever used (inert value kept only so the table stays complete) |
| charcoal_chalk | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| chocolate | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| clockwork | NB3 | confirmed | Dec 19-20 manifest |
| coral | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| crystallized | NB3 | confirmed | Dec 19-20 manifest |
| cubism | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| daguerreotype | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| deco_twenties | NB3 | confirmed | Dec 19-20 manifest |
| deco_twenties_woman | NB3 | confirmed | Dec 19-20 manifest |
| designer_vinyl | NB2.1 | confirmed | Rich, 2026-12-21: Designer Vinyl approved for NB2.1 (resolved: approved man preview = NB2.1 prediction n0s13v5kehrmw0d2j0rvs25cqw; woman preview = NB3 prediction 4rjv375tfhrmr0d2j0ssb5kqrc) |
| disco_king | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| disco_queen | NB2.1 | confirmed | Model test winner decided by eye 2026-12-14 (_runner/winners.json; S1 renders V0122 NB2.1 vs V0123 NB3) (lab index had listed NB3 as proposed) |
| dragon_skin | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| driftwood_resin | NB2.1 | retired | RETIRED 2026-09-15 by Rich (effect-registry body todo, not offerable); no route is ever used (inert value kept only so the table stays complete) |
| ebony | NB3 | confirmed | Dec 19-20 manifest |
| egyptian_pharaoh | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| egyptian_queen | NB3 | confirmed | Round 3 revised prompt actually rendered on NB3 (prediction mc76g5gy0hrmt0d2cwgb94eemg, 2026-12-11) and approved 2026-12-14 ("all three series approved"); S1 master V0130 also NB3 (base effect egyptian_pharaoh is NB2.1 (separate approved row)) |
| elizabethan | NB3 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB2.1)) |
| elizabethan_woman | NB3 | confirmed | Dec 19-20 manifest |
| fabulous_fifties_man | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| fabulous_fifties_woman | NB2.1 | confirmed | Model test winner decided by eye 2026-12-14 (_runner/winners.json; S1 renders V0135 NB2.1 vs V0136 NB3) (lab index had listed NB3 as proposed) |
| fire_face | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| folded_book | NB3 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB2.1)) |
| forest_guardian | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ice | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| impressionist | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| iron | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| jade | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| lichen_granite | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| linocut | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| magic_energy | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| marionettes_portrait | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| mercury | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| mini_figure | NB3 | confirmed | Dec 19-20 manifest |
| mosaic_portrait | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| neon | NB2.1 | confirmed | Dec 19-20 manifest |
| nesting_dolls_portrait | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| oil_impasto | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| origami | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| paper_puppets_portrait | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| pencil_sketch | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| persian_court | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| persian_court_woman | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree (inherits persian_court) |
| petal_sculpture | NB2.1 | confirmed | Dec 19-20 manifest |
| petrified_wood | NB2.1 | retired | RETIRED 2026-09-15 by Rich (effect-registry body todo, not offerable); no route is ever used (inert value kept only so the table stays complete) |
| plushy | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| polished_gold | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| porcelain | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| quilted | NB3 | confirmed | Dec 19-20 manifest |
| reclaimed_bronze | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| renaissance | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| renaissance_woman | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree (inherits renaissance) |
| retro_robot | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| roman_empress | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| roman_general | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| rosie_the_riveter | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree (inherits wwii_soldier) |
| samurai | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| samurai_woman | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree (inherits samurai) |
| sand_form | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| sandstone | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| sea_glass | NB3 | confirmed | Dec 19-20 manifest |
| sheet_music | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| southern_belle | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree (inherits union_soldier) |
| stained_glass | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| starfield | NB2.1 | confirmed | Dec 19-20 manifest (supersedes Dec 14 lab index (NB3)) |
| stone | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| tidewood | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| tin_windup_portrait | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| ukiyo_e | NB2.1 | confirmed | lab approved-prompts index and Round 3 routing agree |
| union_soldier | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| victorian | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| victorian_woman | NB2.1 | confirmed | Model test winner decided by eye 2026-12-14 (website-imagery-refresh _runner/winners.json; S1 renders V0223 NB2.1 vs V0224 NB3; later S2/S3 renders ran NB2.1) (base effect victorian is NB3; the woman side was tested separately) |
| viking_shieldmaiden | NB3 | confirmed | Model test winner decided by eye 2026-12-14 (_runner/winners.json; S1 renders V0225 NB2.1 vs V0226 NB3) |
| viking_warrior | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| watercolour | NB2.1 | confirmed | Dec 19-20 manifest |
| wild_west | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |
| wild_west_woman | NB3 | confirmed | lab index (unrouted woman side tested at lab default) and base effect agree (inherits wild_west) |
| wwii_soldier | NB3 | confirmed | lab approved-prompts index and Round 3 routing agree |

### Groups (48)

| Effect | Model | Status | Source |
|---|---|---|---|
| action_figures | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 13cyq1zv4hrmw0d2ent9mr53zc on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| art_deco | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 272enrqtn9rmw0d2ent9rnagzm on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| art_nouveau | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 8ja4me7tsdrmr0d2entarmfv64 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| art_nouveau_faces | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 4e8yrqhwtdrmt0d2ents6exh2r on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| balloon | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction y9q4jb1x15rmr0d2ents54kzw0 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| bronze | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction mf56drj8k1rmr0d2entsk3vd30 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| carved | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction c38x3wkxvhrmt0d2entv5fqvy4 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| charcoal_faces | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction px8v2c4nzdrmy0d2entvg2vphm on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| chocolate | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction whwrz2n3fsrmt0d2entvd9x97g on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| clockwork | NB3 | confirmed | Groups December Round 2 final, approved 2026-12-14: prediction aqrt42bjhhrmr0d2eq2t0czk8g on google/nano-banana-3 (Round 1 used the same model: prediction xmv1k96evhrmy0d2entvvyyxy0) |
| colored_pencil | NB2.1 | confirmed | Groups December Round 2 final, approved 2026-12-14: prediction zfa3vf7h1drmy0d2eq0af9s0jg on google/nano-banana-2.1 (Round 1 used the same model: prediction 9nanncppyxrmr0d2entv53hrk8) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| colored_pencil_faces | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction me0e65z57drmw0d2entrk95xe8 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| designer_vinyl | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 2k2z8xh4cdrmr0d2env9nkt464 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| driftwood_resin | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction x2c2v7prx1rmt0d2envb50pyj8 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| family_mosaic | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction kwxmnhzjb1rmr0d2env8pvbe0m on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| gold | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction ysy1aghjcnrmr0d2envthwtz70 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| ice | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 21dt5qaazhrmr0d2envs735gvm on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| impasto_faces | NB3 | confirmed | Groups December Round 2 final, approved 2026-12-14: prediction qmmxqn9xq5rmy0d2eq0vf3z3pg on google/nano-banana-3 (Round 1 used the same model: prediction qhtvzdcbehrmy0d2envs0p4tyc) (Round 3 routing file (2026-12-11, other lab sources) said NB2.1; superseded by the 2026-12-14 Groups review) |
| impressionist | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction eka1ab4f9drmw0d2envtq8qf4r on google/nano-banana-3 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB2.1; superseded by the 2026-12-14 Groups review) |
| impressionist_faces | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 99dmy1g9chrmy0d2enw92psveg on google/nano-banana-3 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB2.1; superseded by the 2026-12-14 Groups review) |
| jade | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction gr5mjprjghrmw0d2enw9d6dqd0 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| layered_paper | NB3 | confirmed | Groups December Round 2 final, approved 2026-12-14: prediction 81kwt84ypdrmt0d2eq39z2x54r on google/nano-banana-3 (Round 1 used the same model: prediction mb75ett69srmt0d2enwazrv2pr) (Round 3 routing file (2026-12-11, other lab sources) said NB2.1; superseded by the 2026-12-14 Groups review) |
| layered_paper_faces | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 38e6agjnt9rmr0d2enwbwc2p9m on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| lichen_granite | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction m74ze7nv9hrmy0d2enw99m0a04 on google/nano-banana-3 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB2.1; superseded by the 2026-12-14 Groups review) |
| linocut | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction dwkc0kpmp9rmr0d2enw9c6nxjc on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| marionettes | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction ty62e11ke9rmy0d2envaehr6f0 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| mosaic_faces | NB2.1 | confirmed | Groups December Round 2 final, approved 2026-12-14: prediction j0h04ppnbxrmw0d2eq0vqg5czg on google/nano-banana-2.1 (Round 1 used the same model: prediction x4g8pwgmt9rmy0d2enwvnr23c0) |
| neon | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction eqqwnvthq9rmy0d2enws6qm52m on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| nesting_dolls | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 0zafhx36wdrmr0d2env9428krr on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| origami | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction zk2dxmnb4hrmt0d2enwsq4m53g on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| paper_puppets | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 35m6rxvh0srmy0d2envbeanx6c on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| petal | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 3n889tnan5rmw0d2enwtveqh28 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| plushy | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 36ebxafaf1rmr0d2enwt49m7mc on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| porcelain | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 6m3kh1teddrmy0d2enx98jx154 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| quilted | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction sb9t09mee5rmw0d2enxa048wmc on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| retro_robot | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction w69aga573nrmr0d2enx996z30g on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| sea_glass | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction xmjeyknjhdrmw0d2enx9d5xa58 on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| sheet_music | NB3 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction hnbgsy1h7xrmt0d2enxvnbfdp8 on google/nano-banana-3 (generation-log.csv; Replicate API confirms) |
| silver | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction zecf561ye1rmw0d2enxsz4mkeg on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| stained_glass | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 6ys9403yenrmy0d2enxv7q2x30 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| stained_glass_faces | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 9kt5hnpbadrmy0d2enxtwv4t44 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| stone | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 0vt77qehhnrmt0d2enxra4crkm on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| tin_windup | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 55bpfecrwsrmr0d2envb506q38 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) (Round 3 routing file (2026-12-11, other lab sources) said NB3; superseded by the 2026-12-14 Groups review) |
| ukiyo_e | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction rfvqc98b8srmr0d2enybwhbjpm on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| ukiyo_faces | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction q5pe6x0hk5rmr0d2eny8yqh2nm on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| watercolor | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction 19depa0yy1rmw0d2enyad2gp7m on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |
| watercolor_faces | NB2.1 | confirmed | Groups December Round 2 final, approved 2026-12-14: prediction 76q4sps3d1rmr0d2eq194kh0h8 on google/nano-banana-2.1 (Round 1 used the same model: prediction xns27vjy7xrmt0d2enya6cew08) |
| wax | NB2.1 | confirmed | Groups December Round 1 as approved 2026-12-14: prediction dhrexjb3cnrmw0d2enyb7bea08 on google/nano-banana-2.1 (generation-log.csv; Replicate API confirms) |

### Pets (36)

| Effect | Model | Status | Source |
|---|---|---|---|
| action_figure | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| alabaster | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| art_deco | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| art_nouveau | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| bronze | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| clockwork | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| clown | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| cubism | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / confirmed) |
| deco_twenties | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| designer_vinyl | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| driftwood_resin | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / confirmed) |
| ebony | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| elizabethan | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| ice | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| impressionist | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| iron | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| jade | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / confirmed) |
| mosaic_portrait | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| neon | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| oil_impasto | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| origami | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| pencil_sketch | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| persian_court | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| plushy | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| polished_gold | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / confirmed) |
| porcelain | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / confirmed) |
| quilted | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| retro_robot | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| samurai | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| sea_glass | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| sheet_music | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| stained_glass | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / confirmed) |
| stone | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / confirmed) |
| ukiyo_e | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |
| victorian | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) |
| watercolour | NB3 | confirmed | Rich, 2026-12-21: all 36 Pets effects use NB3 (supersedes every earlier Pets assignment) (previously NB2.1 / ambiguous) |

## Outstanding, separate from routing

- **Bronze mug-panorama regression (open bug, not fixed here).** `lib/v1/shared/mug-panorama.test.ts` fails 3 tests with `mug_bronze_override_not_found`: the December Portraits Bronze prompt body no longer contains the sentence the mug-panorama Bronze override replaces, so a mug-panorama order using Portraits Bronze would throw instead of generating. Cause: the December Bronze body import, not the routing work. Recorded 2026-12-21; to be fixed as its own task.
