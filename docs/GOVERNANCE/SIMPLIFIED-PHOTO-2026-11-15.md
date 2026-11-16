# Simplified upload and photo drawer — 2026-11-15

Authority: supplied Start Your Creation mockup and Stage C upload/drawer brief, superseded by Rich's clarification to preserve the latest implemented gallery. Isolated feature/liten-simplified-ui only. No deployment.

## Changes

- Removed the in-flow upload stamp and its empty band above the gallery.
- Added a left-sliding upload overlay using the official logo, oxblood leather, ivory, gold and supplied copy. It opens on series entry, gates browsing until native validation accepts a source, and returns to the isolated homepage when dismissed without a valid source.
- Native file-selection, file-reading, fitting, session, analysis and safety handlers remain the only processing pipeline. Drag/drop and camera output enter those same handlers. Desktop webcam supports permission failure, capture, Retake, Use Photo and track cleanup. Coarse-pointer devices use the capture-enabled image input.
- Gallery photo drawer overlays rather than resizes the grid: 328px desktop, 300px tablet; mobile uses a bottom sheet. Explore Effects/close collapses it; downward swipe also dismisses the mobile sheet. A thumbnail tab reopens it. A small dedicated strip at the gallery's upper edge keeps the collapsed tab clear of navigation, artwork and labels.
- Drawer opens once for each accepted photo, preserves collapsed state across world switches, and reopens after replacement. Photos use object-fit:contain. Valid existing selections remain with their native engine.
- Upload keyboard focus cycles within the panel; Escape closes it. Existing authentication/age dialogs remain above the upload overlay and retain their handlers. Reduced motion disables the slide animations.

The locked gallery stylesheet, artwork, 3:4 aspect ratios, fonts, titles, world icons, selection styling and spacing rules are unchanged. The collapsed thumbnail strip is the only added gallery space. Classic, Shape handlers, generation, payment and data models are unchanged.

## Files

- public/simplified/photo-ui.next.js and photo-ui.next.css: new approved presentation.
- public/simplified/discovery.next.js: replaces stamp with upload/drawer lifecycle; effect Continue respects native photo readiness.
- public/simplified/studio-bridge.next.js and scripts/review/build-stage-c-pages.cjs: expose native file input/handlers, readiness and existing feedback; load isolated presentation assets.
- public/{portraits,pets,groups}-simplified.next.html: generated copies, not changes to Classic sources.
- test/simplified-photo.browser.cjs and simplified-camera.browser.cjs: new regression coverage; existing gallery/journey fixtures updated for upload-first entry.

## Preservation accounting

Date checked: 2026-11-15. Counts use the generator's split-on-newline convention. Original engines are preserved by tests that remove the generator's explicitly listed isolated adaptations and byte-compare against source.

| Source range | Isolated destination range | Lines in → out |
|---|---|---|
| public/discovery-consolidated-draft.html:1–10945 | public/portraits-simplified.next.html:1–10953 | 10945 → 10953 |
| public/pets.html:1–10491 | public/pets-simplified.next.html:1–10499 | 10491 → 10499 |
| public/groups.html:1–14874 | public/groups-simplified.next.html:1–14919 | 14874 → 14919 |

This task adds a stylesheet/script reference (two lines per series) and four Groups adapter properties. Prior isolated route/resume adaptations remain documented in SIMPLIFIED-JOURNEY-2026-11-14.md. The upload/drawer markup is translated from the explicitly authorized mockup, not claimed as a verbatim port. Existing upload/validation function bodies are called unchanged, not copied or replaced.

## Verification

- 15 source preservation, parsing and catalog tests.
- 21 responsive upload/drawer cases: all three series at 1920×1080, 1440×900, 1280×800, 1024×768, 768×1024, 430×932 and 390×844. Native file readers and handlers with intercepted service responses. Includes modal bounds, focus cycling, valid upload, image containment, collapsed preference, effect selection and replacement preserving selection.
- 21 locked gallery/Shape presentation cases and three native beta handoff contract cases passed with upload-first test setup.
- Camera tests passed: denied permission, absent camera, synthetic webcam capture/Retake/Use Photo and stream release; mobile capture-input wiring; unsupported file; native oversized-after-fitting error (failure injected, not a huge physical file); drag/drop recovery.
- Production build passed with inert build-only process values; existing workspace-root/middleware warnings remain.

Screenshots: .temp/stage-c-photo/{series}-{upload,drawer,collapsed}-{width}.png. Build log: .temp/stage-c-photo/build.log.

Limits: API responses in browser tests were mocked; no real photo was sent to an external service. Physical phone cameras and real webcam permissions still need device verification. Existing local authentication returns 403 preview_email_disabled, so real authenticated service validation/delivery remains unverified. No auth workaround, configuration change, migration, paid generation or deployment was performed. Release status cannot inspect live Vercel without its CLI authentication; the local release baseline is already integrated.
