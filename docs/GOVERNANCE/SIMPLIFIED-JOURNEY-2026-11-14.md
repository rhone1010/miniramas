# Simplified journey wiring — 2026-11-14

User authorization: connect the full journey using existing functionality, preserve approved designs, verify all three series through delivery/resume, no deployment. This supersedes the Shape checkpoint in SIMPLIFIED-SHAPE-2026-11-14.md.

## Implementation

- Isolated homepage People/Groups/Pets CTAs enter the corresponding Simplified page.
- Native photo controls are cloned with their original contents; the adapter invokes the existing upload handlers. Uploaded photo changes are observed in the Groups Curator as well as the original workshop. Curator itself remains hidden.
- Shape Continue calls the original Portraits/Pets startCheckout or Groups runAll. Native subject, authentication, eligibility, beta/paid, submission and delivery mechanisms remain authoritative. No API, prompt, model, payment, entitlement, database or credit logic changes.
- Continue is disabled during a request. Native progress labels and failure messages remain visible; Groups retains its native failure notice after its ordinary button-label refresh.
- Existing resume persistence is called on shape selection and page exit. The isolated Portraits/Pets resume record also remembers whether a shape was explicitly selected, so its default is not mistaken for a customer choice. Restored single selections reopen the appropriate world/Shape.
- Delivery uses a generated isolated copy of the current shared collection page. Only local route destinations change, allowing Back to return to Simplified. Classic source files and shared collection assets are unchanged.

## Port accounting

All references below were checked on 2026-11-14. Counts use the generator's split-on-newline convention. Preservation tests reverse the explicit adaptations and compare every remaining byte.

| Source | Destination | Lines in → out |
|---|---|---|
| public/discovery-consolidated-draft.html:1–10945 | public/portraits-simplified.next.html:1–10951 | 10945 → 10951 |
| public/pets.html:1–10491 | public/pets-simplified.next.html:1–10497 | 10491 → 10497 |
| public/groups.html:1–14874 | public/groups-simplified.next.html:1–14913 | 14874 → 14913 |
| public/pets.html:1–10491 | public/collection-simplified.next.html:1–10491 | 10491 → 10491 |

Deviations authorized by full-journey connection: existing isolated script/style injections; Groups adapter additions; series delivery/return paths; explicit-choice boolean in the existing Portraits/Pets resume record. The collection copy substitutes only quoted local collection/series destinations and collection query destinations. No original Classic source is overwritten.

Runtime upload blocks: Portraits source .photo-stamp at public/discovery-consolidated-draft.html:3508 and Pets equivalent are cloned without changing contents; Groups public/groups.html:5954–5958 curSlot is cloned without changing contents. Destination is the Simplified root after .sc-top. Adaptations: remove the duplicate ID, attach the existing upload operation and keyboard activation, hide after an accepted source exists. No replacement upload copy or artwork.

## Verification and outstanding gate

- 15 source-preservation, parsing, mapping and isolated collection tests pass.
- 21 gallery/Shape browser scenarios across Portraits/Pets/Groups and 1920, 1440, 1280, 1024, 768, 430 and 390 widths pass. Includes native sign-in gating and Portraits/Pets visible retryable failure fixtures.
- Three additional intercepted-API contract tests pass: each native engine submits one beta portfolio request and hands off to the isolated shared collection; Back returns to the correct Simplified series. These do not prove real generation or delivered artwork.
- Production build passes using inert process-only build values. Existing workspace-root/middleware warnings remain.
- Real authenticated generation/delivery/resume is **not verified**. The authorized local server loaded credentials directly from E:/Dev/liten-co/.env.local without copying or printing them; beta was enabled only in that process. A POST with an empty body to its sign-in endpoint returns HTTP 403 with `reason: preview_email_disabled` and `message: Sign-in email disabled during Preview review.` The existing route restricts sign-in to Vercel Production/Preview environments. No auth bypass or configuration modification was made.
- Release status could not read the live deployment because Vercel CLI authentication was unavailable. No deployment was attempted. Local release/production baseline remains 2eccf328.

Artifacts: .temp/stage-c-worlds/*-shape-*.png, final-gallery-results.json, journey-build.log. No real artwork, purchases, migrations, provider changes or announcements were made.
