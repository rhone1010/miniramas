# Stage C desktop/tablet review — 2026-11-12

Branch: `feature/liten-simplified-ui`, containing release baseline `2eccf328`.
Scope: the supplied Responsive World Selection Implementation brief and desktop mockup.
No deployment, live-file promotion, Shape connection, generation, payment, or database changes.

## Review locally

- http://127.0.0.1:4261/portraits-simplified.next.html
- http://127.0.0.1:4261/pets-simplified.next.html
- http://127.0.0.1:4261/groups-simplified.next.html

The existing code-controlled Classic/Simplified switch is unchanged. These remain isolated
review pages; the homepage has not been redirected into the unfinished journey.

## Implementation

- At 768px and above: ivory editorial panel, approved leather background, supplied artwork
  and icons, two-column world grid. Groups has three cards, without Ages Past.
- Panel widths: 22% at 1920+, 25% at 1440+, 29% at 1024+, 32% at 768+.
- Single click opens the registry-backed effect index; double click enters the gallery.
  The separate overlaid Enter action supports touch and keyboard entry.
- Effect-index entries open and scroll to the correct effect, with a gold outline, without
  selecting it. Index columns are three/two/one at the requested breakpoints.
- The index scrolls independently. Short viewports permit page scrolling; selecting a world
  gives the editorial panel at least 900px so the introduction, list and support controls fit.
- Back, photo state, native single-effect selection, previews and the existing Continue
  review checkpoint remain. Continue does not connect Shape.
- Below 768px: existing mobile-only cinematic artwork, strip ordering and interactions.
- All 150 assignments, exact IDs, explicit woman-variant pairs and Classic's room limit remain.

## Supplied assets

Source: `H:/liteneco art files/litenco_discovery_desktop_menu_images-assets/`.
Destination: `public/simplified/assets/worlds/desktop/`.
All nine files retain their source filenames and are SHA-256 identical to the supplied files.
No image edits or generation; binary assets have no source/destination line ranges.

| World | Artwork | Icon |
|---|---|---|
| Toys | desktop_worlds_toys_button.jpg | desktop_worlds_toys_icon.png |
| Elemental | desktop_worlds_elemental_button.jpg | desktop_worlds_elemental_icon.png |
| Ages Past | desktop_worlds_ages_past_button.jpg | desktop_worlds_another_age_icon.png |
| Artists Studio | desktop_worlds_artist_gallery_button.jpg | desktop_worlds_artists_gallery_icon.png |

The supplied `liten-and-co_logo_icon.png` already contains the LITEN CO lettering.
The manifest keeps all eleven mobile asset references separate from desktop references.
The approved existing `public/homepage/simplified/assets/liten-oxblood-leather-seamless.jpg`
is reused unchanged.

## Files changed

Paths below are relative to this worktree, measured on 2026-11-12:

| File | Lines | Role |
|---|---:|---|
| public/simplified/discovery.next.js | 186 | Editorial panel, index and desktop interactions |
| public/simplified/discovery.next.css | 76 | Responsive desktop/tablet presentation |
| public/simplified/world-assets.next.js | 200 | Separate approved desktop assets and mobile breakpoint |
| test/simplified-worlds.browser.cjs | 196 | Responsive interaction and asset checks |
| test/simplified-worlds.test.cjs | 107 | Manifest and preservation checks |

Plus the nine unchanged binary assets and this report. No Classic engine, registry, adapter,
header, Admin or release files changed. The supplied brief contains design requirements,
not a markup/CSS source block; no existing source block was replaced by a recreated port.

## Visual adaptations for review

- Existing global masthead markup and controls are preserved. A Simplified-only CSS rule
  cancels inherited tablet menu grid overrides and compacts existing menu spacing at
  1001–1100px so navigation stays inside the header without overlapping the logo.
  Existing Back/series/photo controls occupy the top
  of the left panel rather than adding a new navigation bar.
- The editorial title wraps on narrow tablets. Card artwork remains proportional.
- The selected-world panel compacts its logo and instruction spacing to make room for the index.
- How It Works and FAQs both reuse the existing Help questions destination, with returnTo.
- Desktop artwork is the supplied four-world set across series; mobile remains series-specific.

## Verification artifacts

Screenshots and browser results are under `.temp/stage-c-worlds/` (not committed).
Naming: `{series}-worlds-{width}x{height}.png`,
`{series}-world-index-{width}x{height}.png`, plus gallery/preview screenshots.
Required viewports: 1920x1080, 1440x900, 1280x800, 1024x768, 768x1024, 430x932, 390x844.
Additional Portraits checks: 767x900, 991x800, 1024x600.

The browser checks use actual local pages and Chromium, without network mocks. Native photo
state is explicitly seeded for selection checks. They verify frontend state preservation,
not authenticated upload, backend session persistence, or end-to-end AI generation.
No model, checkout or manufacturing requests are made.

Automated results: 14 Node tests and 17 Vitest tests pass. Asset checks confirm all nine
desktop files match their originals, and all 150 selectable tiles retain exactly one world.
The complete Chromium interaction pass recorded 171 passing checks across all three series.
Additionally, 27 focused masthead/layout checks passed across all three series. Final
visual review exposed the Groups logo image exceeding its anchor box; the desktop grid
now reserves its actual width. All 18 final desktop logo-image-bound checks passed,
including 1001px and 1100px menu boundaries; desktop screenshots were refreshed again.

Production build did not complete in this environment. First attempt compiled successfully
but its page-data worker exited with Windows code 3221226505. A separate retry then failed
in existing Next/Turbopack Cormorant Garamond font imports:
`Can't resolve '@vercel/turbopack-next/internal/font/google/font'` and
`next/font/google queries have exactly one entry`. No dependencies, build configuration,
or unrelated application files were changed to work around this. Full logs are in
`.temp/stage-c-worlds/build.log`. These static-page browser checks do not constitute a
passing production build.

Release status could not query live Vercel without sign-in. No release was attempted; the
local release baseline is already an ancestor of this branch. Visual approval remains the
checkpoint before Shape integration or deployment.
