# Stage C isolated world-selection review — 2026-11-11

Status: all 150 approved assignments complete; galleries ready for visual review.
Branch: `feature/liten-simplified-ui`, containing release `2eccf328`.
No deployment, generation, payment, database or live-file changes.

## Review pages

- http://127.0.0.1:4261/portraits-simplified.next.html
- http://127.0.0.1:4261/pets-simplified.next.html
- http://127.0.0.1:4261/groups-simplified.next.html

These are standalone isolated review entry points. The locked Stage B homepage still
links to Classic; it has not been silently redirected to an incomplete new journey.

Four edge-to-edge strips for Portraits/Pets, three for Groups; registry names and
real existing artwork; selected series and Back; full-strip targets; world switching
inside the gallery; effect preview with Select Effect/X; selected highlight; sticky
Continue. Customer-facing Curator, old progress bars and old Review/Craft controls
are hidden only in Simplified mode. Internal source/selection/safety code remains.

Continue opens a clearly labelled **Stage C review checkpoint**. It does not call
Shape, Review, generation, entitlement, payment or checkout. Shape connection is
intentionally awaiting approval. Back from a gallery returns to the world strips
without changing photo/selection; Back from the world landing uses browser history.

## Configuration and preservation

`public/simplified/discovery-config.next.js` is a code-only switch for these isolated
pages (`mode: 'simplified'`; change to `classic` to retain the original presentation).
No customer switch or live route/configuration was added. The previously mentioned
site-wide UI switch was not present in the Stage B baseline; this does not claim one
already existed. No session-mode migration or new underlying session model was added.

`scripts/review/build-stage-c-pages.cjs` copies the current engines to NEW preview
filenames, preserving the separately existing `.next.html` files. It inserts only
configuration/presentation includes and a Groups closure bridge. The byte-reconstruction
test removes those exact additions and verifies the original source bytes.

Portraits/Pets use existing `toggleSelect`, `resolveEffectId`, `previewUrlFor` and
source state. Groups uses existing `addToQueue`, `removeFromQueue`, `previewFor`,
`pickSource` and `saveResume`. Selection calls no new generation path. Existing
multi-photo/subject safety functions and future generation gates remain unchanged.
Choosing a new single effect uses the native removal/selection operations. Simply
changing worlds or navigating Back does not clear existing selections.

## Approved taxonomy complete

The supplied `LITEN-approved-150-effect-world-mapping-2026-11-11.md` is preserved
byte-identically beside this report. Its original mapping plus explicit overrides
now populate `public/simplified/world-assets.next.js`, with `mappingComplete: true`.

| Series | Artists Studio | Elemental | Toys | Ages Past | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Portraits | 15 | 26 | 10 | 15 | 66 |
| Pets | 12 | 13 | 6 | 5 | 36 |
| Groups | 21 | 17 | 10 | 0 | 48 |
| Total | 48 | 56 | 26 | 20 | 150 |

Every active selectable registry ID has exactly one assignment. No missing,
duplicate, retired or separate woman-variant tiles. Tests compare each original
audit row with the manifest after applying the approved Daguerreotype/Pets overrides.
The seven new period-costume tiles remain in Ages Past with their explicit pairs.
No registry, prompt, preview, eligibility, generation or Classic file was changed.

## Provisional desktop strip files needed

Replace `src`/`position` in `public/simplified/world-assets.next.js`; no navigation
or layout changes are needed. Existing verified assets are temporary references,
not final custom crops. Wide desktop strips crop these mostly square images tightly.
No artwork was generated, repainted or modified.

| Final filename | Existing effect ID | Current asset |
| --- | --- | --- |
| portraits-ages-past.jpg | victorian | /previews/effects/victorian/man@2x.jpg |
| portraits-elemental.jpg | bronze | /previews/effects/bronze/man@2x.jpg |
| portraits-artists-studio.jpg | impressionist | /previews/effects/impressionist/man@2x.jpg |
| portraits-toys.jpg | action_figure | /previews/effects/action_figure/man@2x.jpg |
| pets-ages-past.jpg | samurai | /previews/pets/pets_samurai.jpg |
| pets-elemental.jpg | stone | /previews/pets/pets_stone.jpg |
| pets-artists-studio.jpg | mosaic_portrait | /previews/pets/pets_mosaic_portrait.jpg |
| pets-toys.jpg | plushy | /previews/pets/pets_plushy.jpg |
| groups-elemental.jpg | driftwood_resin | /previews/groups/groups_driftwood_resin.jpg |
| groups-artists-studio.jpg | art_deco | /previews/groups/groups_art_deco.jpg |
| groups-toys.jpg | designer_vinyl | /previews/groups/groups_designer_vinyl.jpg |

Gallery names come directly from the registries, including `Designer Vinyl` for the
Groups strip's `designer_vinyl` effect. No effect IDs, labels or eligibility changed.

## Initial verification (historical; current results at end)

- `node --test test/simplified-worlds.test.cjs`: 11 passing checks. Preserved source
  bytes, all inline scripts parse, existing asset files, current active registry IDs,
  4/4/3 strip counts, unique future filenames, Classic guard and disconnected Shape.
- `node test/simplified-worlds.browser.cjs`: 36 passing real Chromium checks across
  Portraits/Pets/Groups at 390×844, 768×1024 and 1440×900.
- Tested strip clicks, world filtering/switching, fullscreen mobile preview, X/Escape,
  native selection/highlight, retained photo/selection during gallery Back, accessible
  sticky Continue, checkpoint instead of Shape, no horizontal overflow, viewport fit,
  no generation/payment POSTs and no uncaught page errors.
- Test server serves actual local files, with backend unavailable (503). Selection
  checks explicitly seed native in-memory photo state in disposable browser contexts;
  they do NOT verify authenticated upload, analyze, API session persistence or a
  complete customer generation journey. No service requests were mocked as success.
- No production build was run for these isolated static HTML/CSS/JS additions.
- Screenshots and results: `.temp/stage-c-worlds/`, 27 PNGs plus `results.json`.
  Naming: `{series}-{worlds|gallery|effect-preview}-{width}x{height}.png`.

## Port verification (2026-11-11)

Line counts use UTF-8 text split on newline, including a final empty line. All
listed preserved ranges are byte-identical; each row's input/output count matches.

| Source | Lines | Destination | Lines | Count in/out |
| --- | --- | --- | --- | --- |
| public/discovery-consolidated-draft.html | 1–3413 | public/portraits-simplified.next.html | 1–3413 | 3413/3413 |
| public/discovery-consolidated-draft.html | 3414–10937 | public/portraits-simplified.next.html | 3416–10939 | 7524/7524 |
| public/discovery-consolidated-draft.html | 10938–10940 | public/portraits-simplified.next.html | 10944–10946 | 3/3 |
| public/pets.html | 1–3409 | public/pets-simplified.next.html | 1–3409 | 3409/3409 |
| public/pets.html | 3410–10488 | public/pets-simplified.next.html | 3412–10490 | 7079/7079 |
| public/pets.html | 10489–10491 | public/pets-simplified.next.html | 10495–10497 | 3/3 |
| public/groups.html | 1–5817 | public/groups-simplified.next.html | 1–5817 | 5817/5817 |
| public/groups.html | 5818–13741 | public/groups-simplified.next.html | 5820–13743 | 7924/7924 |
| public/groups.html | 13742–14871 | public/groups-simplified.next.html | 13764–14893 | 1130/1130 |
| public/groups.html | 14872–14874 | public/groups-simplified.next.html | 14897–14899 | 3/3 |

Only additions, authorized by Stage C's instruction to build the new responsive
interface using existing infrastructure:

- Portraits 3414–3415 and 10940–10943: config, CSS, series identity, adapter, manifest, UI.
- Pets 3410–3411 and 10491–10494: same presentation includes.
- Groups 5818–5819, 13744–13763, 14894–14896: config/CSS, native closure adapter,
  series identity, manifest/UI.
- Totals: Portraits 10940→10946 (+6); Pets 10491→10497 (+6);
  Groups 14874→14899 (+25). No source-line replacement or deletion.

All new UI modules are authored under the explicit Stage C layout and interaction
brief, not claimed as byte-ports of an unavailable HTML design source.

## Mobile-only artwork integration — 2026-11-11

All 11 JPEGs from `H:/liteneco art files/Litenco_worlds_menu_images-assets` were copied
byte-identically, with their original filenames, to `public/simplified/assets/worlds/mobile/`.
No image processing or generation. Binary equality checked for all 11 files.
Manifest entries now separate `mobile` and `desktop`; existing desktop paths and
positions are preserved. Native picture/source selection uses the existing phone
breakpoint (max-width 600px). Tablet and desktop never request the mobile crops.
The materials filenames map to the approved Elemental world; no effect IDs change.

Verified: 11 unit tests and 45 Chromium checks at 390×844, 768×1024, 1440×900.
All three mobile world screens visually inspected. Four/four/three strips fit the
viewport; no horizontal overflow. Source selection, asset loading and no mobile
asset requests on tablet/desktop are explicitly checked. Existing gallery/selection
checks pass. Same static-server and in-memory photo fixture limitations apply.
No production deployment or Shape connection. Release status could not read Vercel
authentication; this does not prevent isolated local verification.

## Production registry integration — 2026-11-11

Merged `release/production` at `2eccf328` into this feature branch without conflicts
(merge `c9f11860`). Mobile-only assets were preserved from `878cd46b`.
The public registry already matches the authoritative TypeScript source; it did
not need regeneration. No prompt, preview manifest, Classic page, payment or
generation file differs from the merged release.

Simplified Ages Past now exposes all 15 tiles: the seven existing period costumes,
Daguerreotype and the seven new explicit pairs. The adapter uses the emitted
registry `tileOf` helper for restored variant IDs, replacing its suffix assumption.
Native `resolveEffectId` still supplies selected payload IDs. Pure tests compare
the browser helpers with exported `womanVariantOf`, `tileOfVariant`, `isVariantId`.
No woman variant receives a separate tile.

The expanded gallery exposed an inherited tablet body scroll lock. Two scoped
Simplified-only CSS rules restore document scrolling; Classic CSS is untouched.
Classic `public/portraits.html` retains `CAP = 7` at line 8195 and
`all.slice(0, CAP)` at line 8483. Its Another Age room therefore still omits the
seven new tiles. Changing Classic room capacity requires a separate product decision.

Verification:
- 11 Node tests: source byte preservation, 66/36/48 current selectable counts,
  manifest path separation, Classic guard and disconnected Shape.
- 17 Vitest tests: `npx vitest run --config test/simplified-registry.vitest.config.mjs`;
  includes the existing 13 period-costume tests plus four Simplified integration tests.
  Covers all 14 prompt bodies, explicit pair relationships, preview dimensions/paths,
  native resolver behavior and restored variant highlighting. No external calls.
- 48 Chromium checks: 390×844, 768×1024, 1440×900 for all three series;
  additionally selects all seven new tiles as both man and woman at each resolution,
  verifies actual SELECTED keys/base IDs, correct decoded previews and highlights.
- `npm run build` passes (110 static pages), using process-only inert Supabase,
  Stripe and OpenAI placeholders. Initial build failed for absent Supabase/OpenAI
  configuration. No credentials/configuration files changed, no service validation
  claimed. Existing build config skips TypeScript checking; existing workspace-root
  and middleware deprecation warnings remain.
- No AI generation/end-to-end backend verification. No deployment.

Current portrait source port after merge (2026-11-11):

| Source | Lines | Destination | Lines | Count in/out |
| --- | --- | --- | --- | --- |
| public/discovery-consolidated-draft.html | 1–3413 | public/portraits-simplified.next.html | 1–3413 | 3413/3413 |
| public/discovery-consolidated-draft.html | 3414–10942 | public/portraits-simplified.next.html | 3416–10944 | 7529/7529 |
| public/discovery-consolidated-draft.html | 10943–10945 | public/portraits-simplified.next.html | 10949–10951 | 3/3 |

Source total 10945, destination 10951. Only six existing Stage C include lines
are added (3414–3415, 10945–10948), authorized by the isolated interface brief.
All copied source bytes match; Pets/Groups ports are unchanged.

At this earlier checkpoint the other 118 assignments were pending. The completion
below supersedes that mapping blocker. Dedicated desktop artwork and Shape approval
remain pending. Mobile artwork integration itself is complete.

## Full approved mapping verification — 2026-11-11

- 14 Node tests passed, including exact 150-ID coverage, per-world totals, duplicate
  declaration detection and effect-by-effect agreement with the approved audit.
- 17 Vitest tests passed, including all 14 new costume prompt bodies and explicit
  variant helpers. An initial sandbox temporary-file rename error was resolved by
  running the same local tests outside the sandbox; no application change required.
- 57 real Chromium checks passed across all three series at 390×844, 768×1024 and
  1440×900. Every world gallery exposes exactly its assigned IDs, all 150 thumbnail
  images decode at every viewport, mobile-only artwork stays off tablet/desktop,
  selection and backward navigation remain functional, and Shape remains blocked.
  Each of the seven new Portraits pairs was previewed and selected as man and woman
  at every viewport with correct native selected IDs and decoded large previews.
- Screenshots include each world gallery as
  `.temp/stage-c-worlds/{series}-{world}-gallery-{width}x{height}.png` plus the
  existing world-selection and effect-preview views. Selected mobile and desktop
  gallery screenshots were visually inspected. No horizontal overflow detected.
- `npm run build` passed using inert process-only service placeholders. No service
  credentials or configuration files were changed; this is build verification only.
- Local browser selection checks use the previously documented in-memory photo
  fixture. Authenticated upload, backend persistence and AI generation are not
  claimed as verified. No generation/payment POSTs or uncaught page errors occurred.
- Release status could not read Vercel's live deployment (CLI authentication).
  Local `release/production` remains `2eccf328`, already merged without conflicts.
  Nothing deployed; no Shape connection, database or payment changes.

No UI blocks were ported in this completion: only the assignment data and tests
changed. The approved audit file was copied unchanged; mapping keys/world slugs
are the existing manifest format, with only the document's explicit overrides.
