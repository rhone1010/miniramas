# Gift Shop: direct 21:9 mug, three versions, Approve & Add to Cart (2026-10-29)

Backend only. Nothing here is applied, deployed or paid for. Branch `cc/gift-mug-variations`, built on `cc/gift-selected-effects` (55c7a86b). Migration 061 is NOT applied.

## What is one engine, what is two

Two entrances (photo upload, My Collection) feed ONE catalog, ONE session/line/composition/approval/checkout/order/manufacturing path. Nothing was duplicated. The two artwork-preparation paths are:

| | Gift Shop (photo session, product-first) | Print Shop (Collection session) |
|---|---|---|
| artwork | generated for the product after it is chosen | the owned piece, never overwritten |
| mug | ONE direct NB2.1 21:9 / 1K generation (`mug_panorama_21x9`) | existing deterministic panel from the owned piece (unchanged) |
| versions | 1 + 2 free variations, max 3 per picture shape | none (`variations_not_available`) |
| approval | `add-to-cart` (below) | existing: compose, review, approve before payment (unchanged) |

## Direct 21:9 mug

`lib/v1/shared/mug-panorama.ts` holds the approved modifier (verbatim), the mug-only bronze correction (Portraits and Groups; Pets bronze unchanged, as tested) and the request (`21:9`, `1K`, one attempt). The three series generators take an internal-only `mug_panorama` flag (`generatePortraitsRender`, `generatePetsRender`, `generateGroupsRender`; routes accept it from the internal call only): prompt = the unchanged effect prompt (+ bronze correction) + blank line + modifier; one NB2.1 request with `aspect_ratio: '21:9'`, `resolution: '1K'`; `max_attempts` forced to 1 (a below-bar likeness is recorded as `below_bar`, never regenerated). No square generation, no outpaint, no seam work, no duplicate faces.

Then the existing path: `conformTo` trims a sliver (about 2 to 3%, bound 10%) to the file's exact 89:37 shape and resamples to the nearest grid size (about 1602 x 666), the master is stored privately, and on purchase the existing print preparation upscales it to the whole 2670 x 1110 `GLOBAL-MUG-W` file (`mug_wrap` profile, layout `mug_panorama_21x9`: the picture rolled 734 px so its middle is on the right-handed face; nothing cut, mirrored or extended). No unprinted band, handle clearance or 360-degree coverage is assumed.

**Placement, from the template guides only** (`mugPanoramaGuides()`): file edges meet at the handle; x = 1334.5 is opposite it; the right-handed face is centred on x = 2069 and the left-handed face on x = 598. The roll is therefore `2069 - 1335 = 734` (derived, not a literal), which puts the subjects on the face the mockup shows. A picture that covers the whole circumference has ONE join (its left and right edges meet), always half a turn from its middle: at x = 734. The two faces are themselves about half a turn apart, so that join necessarily falls on the LEFT-HANDED face, 136 px from its centre. It is background only (subjects take the middle, 95% of the height), it is not blended or hidden, and no roll avoids it: moving it off that face moves the subjects off the right-handed one, and no roll puts it under the handle (x = 0, hidden) without putting the subjects on the back. The plan records `joinFileX: 734, joinFace: 'left_handed', joinOffsetFromFaceCenterPx: 136`. Handle width and lab clearance remain unverified and are not used.

`composition` for a mug is now `'panorama'` (or omitted). `'square'` and `'landscape'` are refused for NEW generations with `400 invalid_composition { supported: ['panorama'] }`. Generations, compositions and orders made earlier keep their layout (`mug_single_panel`, `mug_single_panel_v2`, two-face) and still print. A legacy six-preview session and a Collection mug are unchanged.

## API contracts Codex needs

All under `/api/v1/gift/sessions/{id}`, signed-in, owner-only (404 `session_not_found` otherwise).

**Request another version** `POST /generations { productId, idempotencyKey, mode: 'new', composition?: 'panorama' }`. 200 `{status:'ok', generation, reused, session}` / 202 `partial` (poll or repeat the key). Errors added: `409 version_limit {max:3, used}`, `409 variations_not_available` (Collection session). The first picture is the same call with the default mode. Repeating a key returns the same version and spends nothing, even at the limit.

**GenerationView additions** (`session.generations.items[]`): `selectionUrl` (watermarked, about 640 px long edge, 1 h signed; null until ready), `url` (watermarked large view, at most 1200 px long edge), `version` (1 to 3; null if failed), `selectedLineIds` (cart lines currently built on it). **GenerationsView addition** `versions: { enabled, max: 3, groups: [{ geometryKey, used, remaining, generationIds }] }`; `remaining` is what the "make another" button reads. Versions are per picture shape: products with the same `geometryKey` (all 2:3 prints, all squares, the mug is `a2405`) share the three.

**Approve & Add to Cart** `POST /generations/{gid}/add-to-cart { productId, lineId?, copies?, frameColor? }` returns `{ generation, session, line, changed }`. One call: accepts that version, upserts the product's line (found by `lineId`, else by product, so a repeat never makes a second line), binds the version as the line's approved composition (sha256, size, frame colour, layout pinned). `changed:false` on a repeat. Errors: `generation_not_ready`, `generation_not_found`, `composition_geometry_mismatch` (picture shape is not the product's), `finish_required` (frame products need `frameColor` stated, or already on the line), `cart_line_conflict` (a `lineId` that belongs to another product), `lines_locked` (an order exists), `product_not_available`, `invalid_lines`. Switching: call it again with another `gid`; the earlier composition is superseded (history kept, `supersededReason: generation_changed`), quantity is kept, nothing is generated. A new frame colour, size or product likewise supersedes (size and product are different `productId`s, so a different line).

**Watermarked previews** are unchanged calls: `GET /product-preview?productId=&generationId=` (watermarked, at most 1200 px, `watermarked: true, productionPrintFile: false`). For a panorama mug `beautyInput.placement.layout === 'mug_panorama_21x9'`, `beautyInput` is the 1335 x 555 view (which IS the picture; `placement.viewRectPx` is the whole view). That one view is not reduced to 1200 because the placement is expressed in its pixels.

**Unchanged:** `POST /generations/{gid}/accept`, `PUT /lines`, `POST /checkout`, `finalize`, release. Payment verification, final approval and release are separate steps and approving or paying never releases to manufacturing.

## Asset classes

1. Selection preview: about 640 px long edge, watermarked after the reduction, `gift/{session}/selection/{generation}.jpg`.
2. Large view, composition previews, six-preview and Collection previews, product-preview and every UNPAID line mockup: at most 1200 px long edge (`lib/v1/gift/preview-limits.ts`), reduced BEFORE the watermark. A purchased line's own clean mockup and the owner's Collection downloads are not previews and are not reduced. The one exception is the mug beauty-input view (1335 x 555, itself a reduced view whose placement coordinates are in its pixels). `GenerationView.width/height` describe the stored picture's shape, not the preview file.
3. Production artwork: the stored master, private bucket, never signed or named in any view (`/masters/` appears in no response). Purchased-line mockups and Collection downloads are unchanged.

The watermark is baked server-side (the existing Foyer watermark). It is a deterrent, not a guarantee against reconstruction.

## Migration 061 (not applied)

Replaces `gift_reserve_generation` with the same signature, adding `raise exception 'version_limit'` when the session already holds 3 non-failed, non-correction generations of the requested `geometry_key`, under the session row lock that already serialises allowance. Nothing is updated, backfilled or dropped; a session that already holds more than three keeps every row. Requires 059 and 060. Until it is applied the service layer enforces the same limit (`startGeneration` checks before reserving), so the only gap is two simultaneous requests. Deploying the code before 061 is safe.

The replay of the key of a FAILED generation is a new attempt and needs a version slot like any other: with three other non-failed versions of its shape it is refused (`version_limit`) and the row stays failed, taking nothing. No request sequence can exceed three non-failed versions of a picture shape. (The one post-purchase correction is a separate generation, `kind: correction`, outside the three by design.) Migration order, dependencies, validation and rollback: `GIFT-MIGRATION-ORDER-059-061-2026-10-29.md` and `gift-061-preflight-and-verify.sql`. 061 refuses to install without 059 and 060.

## Allowance

APPROVED: three versions consume three of the existing six free generations per session; no additional allowance. Three versions of two product shapes use all six; a third shape asks for the $2.99 pack of six.

## Tests

`lib/v1/shared/mug-panorama.test.ts` (modifier verbatim, bronze, one NB2.1 request per series at 21:9/1K), `lib/v1/print/mug-panorama.test.ts` (layout, roll, view, profile, refusal, earlier layouts), `lib/v1/gift/generation-versions.test.ts` (three-version cap, idempotency, concurrency, Collection, privacy and sizes, add-to-cart, switching, finish/size/product invalidation, checkout pins the approved version, no release), `lib/v1/gift/migration-061.test.ts` (real Postgres via PGlite). `generation-journey`, `gift-families`, `generations` tests were updated for the panorama and the three-version rule.
