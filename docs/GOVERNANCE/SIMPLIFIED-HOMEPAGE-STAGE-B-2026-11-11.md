# Simplified homepage — Stage B visual review

**Current review:** the final revisions at the end of this document supersede the earlier world-navigation, holiday-image and wordmark notes. Earlier sections record the initial implementation history.

## Scope and preservation

Branch: `feature/liten-simplified-ui`. Verified release and live baseline at start: `2b1507eaa7f3e479f8493dabe1faac5492335ec0`.
Permanent annotated Classic tag: `classic-preserved-2026-11-11-2b1507ea`.
Existing `codex/beta-admin-integration` work at `c38c9dea` and untracked local material were preserved.

Only new isolated homepage files, supplied asset copies, this handoff, and a browser test were added. No existing application file, live route, registry, backend, auth, beta setting, session, or database was modified. No deployment was performed.

Review route: `/homepage/simplified/index.next.html`.
Local preview: `http://127.0.0.1:4261/homepage/simplified/index.next.html`.
The local static preview deliberately returns an unavailable response for APIs; it is a visual/interaction preview, not an authenticated staging environment.

## Design authority

- Consolidated brief: `C:/Users/richh/.codex/attachments/47d25aa4-585e-421b-a4b9-251a064d6794/Pasted text.txt`.
- Approved visual: `H:/temp/codex-clipboard-5ee2402b-70c5-47ba-ba5a-05a0535960df.png`.
- Subsequent user approval makes that visual and brief authoritative; obsolete `liten_homepage_wireframe.html` was not used.
- User approval limits this work to Stage B. The creation journey, taxonomy implementation, and session-consistent developer UI switch are Stage C/later work, pending visual approval.

## Implementation

- Responsive supplied tree-shadow backgrounds; two manual artwork decks with independent One Person, Groups, and Pets positions.
- Six exact approved photograph/artwork pairs. Existing 3D perspective/rotation technique retained; staggered per-card clocks, immediate manual flip, five-second manual pause, global pause, reduced motion, offscreen/tab pause, and back/forward-cache restart.
- Existing Gift Shop imagery and destination; four creative-world cards with a series chooser. Ages Past offers Portraits and Pets only.
- Existing shared masthead, menus, cookie controls, authentication handlers, and beta restrictions are loaded unchanged. Page-local logo typography and Gifts label reflect the supplied design.

## Port and adaptation record

Line counts below record the initial Stage B commit `86d3ad5b`, inspected on 2026-11-11; source file timestamps are 2026-11-05, destination timestamps 2026-11-11. Subsequent requested adjustments are recorded below.

| Source | Destination | Verification / authorized changes |
|---|---|---|
| `public/homepage/homepage.next.css`, 258 lines, lines 1–4 | `public/homepage/simplified/homepage.next.css`, 19 lines, lines 1–4 | Four lines in / four out; exact text equality; no deviations. |
| `public/shared-masthead.next.css`, 89 lines; `public/shared-masthead.next.js`, 60 lines | Referenced by `public/homepage/simplified/index.next.html`, 88 lines, lines 9 and 11 | Reused in place, no source bytes changed. Page-scoped presentation is authorized by brief §2 Header; no shared handler edits. |
| `public/homepage/splash.next.css`, 40 lines, lines 4–8 and 16; `public/homepage/splash.next.js`, 97 lines, lines 66–75 | New homepage CSS line 11; JS lines 44–108, 140 lines total | Adaptation, not claimed as a verbatim port: six button cards replace the original three-panel schedule; selectors and DOM differ. Brief §3 explicitly requires six pairs, manual interaction, staggered independent clocks and five-second pauses. Perspective 1400px, preserve-3d, 1000ms easing, hidden backfaces and cumulative 180° turns retained. |
| Five supplied `hero-shadow-*.jpg` files | Same filenames under `public/homepage/simplified/assets/` | SHA-256 equality for each; no image processing. |
| `C:/Users/richh/Downloads/Deep Oxblood Leather Texture.jpg` | `public/homepage/simplified/assets/liten-oxblood-leather-seamless.jpg` | SHA-256 equality; only the explicitly approved filename changes. |

All other homepage markup and page-scoped responsive CSS implement the explicitly approved visual/brief rather than claiming a verbatim HTML source port. Source artwork is referenced at its existing location.

## Visual differences for approval

- The hero uses existing stained-glass portrait and mosaic-cat artwork, with more existing images accessible manually. These differ from the mockup's couple and marble-cat images.
- Six approved pairs replace the five illustrative thumbnails visible in the mockup, as required by the consolidated brief.
- Gift imagery is the existing Christmas product montage, not a recreated version of the mockup's bespoke mug/frame composition.
- Creative-world images use existing mosaic, jade group, marionette, and Persian Court assets. The ornamental divider uses a simple diamond; the bespoke flourish in the mockup has not been reproduced.
- Working More/Account menus and the shared support footer remain. No nonfunctional search or cart icons were added. Existing beta restrictions remain in the shared masthead.

## Verification

29 local Chromium checks passed at 390×844, 430×932, 768×1024, 1024×768, 1440×900 and 1920×1080:

- No horizontal overflow; all image references decode; slider controls do not overlap card navigation.
- Mobile menus and Help; independent manual sliders; world choice links, unavailable combination exclusion, and Back focus restoration.
- Mobile carousel movement; six approved pair identities; immediate manual flip and five-second pause while another card continues; global pause; reduced-motion operation; no uncaught JavaScript errors.
- JavaScript syntax checks passed. Supplied assets are byte-identical. Existing tracked Classic homepage, shared masthead and middleware diff is empty.

Production build: compilation succeeded with network access. Page-data collection then failed at `/api/admin/auth/login` with `supabaseUrl is required` because this checkout has no configured Supabase environment. No credentials were copied or invented and no unrelated build configuration was changed. This is not a successful full build.

Screenshots and machine-readable results: `.temp/simplified-homepage-review/homepage-{width}x{height}.jpg` and `browser-results.json`. Network-enabled build output: `build-network.log`.

Re-run browser checks against the local static preview with `node test/simplified-homepage.browser.cjs`. `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` select an existing installed Playwright/Chromium pair; no dependencies were added.

## Stage C boundary

Hero and world links currently lead to existing Classic series routes. World intent is carried as `creativeWorld`, but existing destinations do not yet implement the new filtering/upload-first/single-effect behavior. Authentication and generation were not exercised by these visual tests. The developer-controlled Classic/Simplified session switch remains unimplemented until the creation stage.

Approved future category totals: Portraits Artists Studio 15 / Elemental 26 / Toys 10 / Ages Past 8; Pets 12 / 13 / 6 / 5; Groups 21 / 17 / 10. All 143 selectable IDs, eligibility and generation behavior must remain intact. Portraits Daguerreotype moves to Ages Past; Pets Victorian, Elizabethan, Persian Court, Deco Twenties and Samurai move to Ages Past; Pets Art Deco stays Artists Studio; Plushy belongs to Toys throughout. No taxonomy file was changed here.

Stop for visual approval before Stage C or deployment. Any eventual release must follow `scripts/release/release.mjs`; Production has not been changed.

## Requested mobile corrections — 2026-11-11

- Removed the near-opaque brown overlay hiding the supplied oxblood leather. Both dark sections and the masthead now use the original texture directly.
- Mobile hero actions are rounded rectangles below the images, labeled Transform People and Transform Pets. Removed the large on-image action text on mobile. Moved the smaller One Person/Groups toggle to the image bottom. Smaller mobile creative-world labels remain below their images.
- Mobile transformations now show one centered image, an on-image flip icon, and compact rectangular previous / play-pause / next controls below it. Removed the Play animation text control.
- Mobile autoplay starts with the photograph, flips at two seconds, and advances three seconds later. Manual arrows and swipes reset the active pair to its photograph. Play/pause controls both flipping and advancement; reduced motion defaults to paused. Desktop staggered flip behavior remains. Existing manual five-second per-card pause remains.
- Updated browser verification covers these corrections at all six sizes: 33 checks. Fresh screenshots replace the initial local screenshots. No Production or Stage C changes.
- The previously reported full-build blocker (missing local Supabase environment) remains; these revisions affect only static homepage presentation and its browser test.

## Final Stage B revisions — 2026-11-11

The user's approved final sequence is implemented: Hero → Gift Shop → See the Transformation → Explore What's Possible → existing footer. The original official `/homepage/liten-and-co.png` mark is restored through the unchanged shared masthead. The page no longer replaces it with a wordmark.

The four world cards are static `div` previews. Removed their click handlers, series dialog, links, keyboard affordances and hover-border change. The taxonomy and series eligibility remain future Stage C work; no registry changes.

Gift artwork defaults to the existing, untouched `public/homepage/assets/heroes/homepage_hero_images_groups.jpg` (2076×757). SHA-256: `2CF51848F4734E0940A65AED4BEA9816C4F5E5AB274AD1E00F13152DBED6AAC4`. Responsive right-aligned crops keep the full vertical composition and the principal frame, two mugs and cards visible. Existing copy and CTA remain unchanged.

Separate seasonal asset: `public/homepage/simplified/assets/homepage_hero_images_groups-christmas.png` (2078×757). Generated with the built-in imagegen edit tool from the original, then copied into the feature workspace. It adds background fairy lights, evergreen accents and one small wrapped gift. This AI-edited variant is a visual-review asset, not a pixel-identical copy of the original. Original image bytes remain untouched.

Select the image in `public/homepage/simplified/homepage.next.js:6`: `giftImageVersion = 'original'` (default) or `'christmas'`. No automatic seasonal clock, customer control, deployment or configuration change is involved.

Image-edit prompt used:

> Edit target: the supplied wide LITEN product photograph. Create a separate subtle Christmas seasonal version. Keep original 2076:757 panoramic aspect ratio and exactly the same camera, framing, composition, room, all products, mugs, frames, cards, ALL people and artwork printed on those products, existing book lettering, sunlight, furniture and details. Change ONLY add understated warm fairy lights in the background, tasteful small evergreen greenery near the display, and exactly one small wrapped gift in unused space. No decoration over any product or artwork or face. No added typography, captions, promotions, logos, snow, other gifts or extra products. Do not reimagine or replace the printed artworks. Photographic natural detail. Preserve the original artwork and people faithfully. Save the edited output as a separate asset; do not change the source.

Port verification (source revision `07e2be27`, destination final Stage B, inspected 2026-11-11):

- `public/homepage/simplified/index.next.html:55–61` → same file `65–71`: transformation section, 7 lines in / 7 out, text identical; position only changed per final brief §1.
- Same file `64–69` → `56–61`: Gift Shop copy/CTA, 6 lines in / 6 out, text identical. Picture line replaced per §2; original image referenced in place.
- Official logo reused in place; original brand asset and shared masthead files have no changes.
- Current file counts: HTML 86, CSS 40, JavaScript 167, browser test 168 lines; dated 2026-11-11. No changes to hero slider or transformation timer code in this revision.

Verification: **40 Chromium browser checks passed** across all six sizes, including official logo, section order, product crop, static worlds, unchanged slider positions, mobile timed advance, desktop staggered flips/manual pause, reduced motion, menu access and no page overflow. Original and seasonal settings both load. The seasonal setting was exercised by substituting only that constant in the test browser's JavaScript response; the on-disk default remains original. No backend responses or journeys were mocked as verification.

Updated screenshots: `.temp/simplified-homepage-final-review/homepage-390x844.jpg`, `homepage-1440x900.jpg`, remaining four viewport screenshots, and `gift-christmas-390.jpg` / `gift-christmas-1440.jpg`. JavaScript syntax and Git whitespace checks pass. Original hero and logo tracked diffs are empty. The previously documented full-build environment blocker is unchanged; no new full build claimed.

Await visual approval. No Production deployment or Stage C work.

## Approved Gift Shop splash replacement — 2026-11-11

User-supplied H:/temp/codex-clipboard-323df703-9893-4c7d-bbee-4d99191f4b5d.png copied byte-for-byte to public/homepage/simplified/assets/homepage_hero_images_groups-christmas.png. Both SHA-256 values: F0C2D02280665A307ECFECEFC4AC3A224AB28D6884732B2A240EB54EF4CF8EEF. This supersedes the earlier generated seasonal asset. No regeneration or image editing.

The default is now christmas, per the user's instruction to use this splash. The original year-round image remains unchanged and selectable through the existing constant. HTML line 62 (one line in/out) changes only the source path; JavaScript line 6 (one line in/out) changes only the default. All layout, copy and cropping styles are unchanged. Browser expectations updated to exercise the approved default and original fallback. No deployment or Stage C work.
