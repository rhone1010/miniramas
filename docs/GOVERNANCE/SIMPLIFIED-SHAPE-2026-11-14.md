# Simplified Shape review — 2026-11-14

Existing Shape DOM is reused at runtime, not recreated. Approved adaptations: tighter spacing; circular markers removed; 3px oxblood selection border; Continue muted and disabled until an explicit native shape selection. Back preserves photo/effect/shape state. Groups retains its native ratio eligibility. Continue after Shape stops at a review checkpoint; no generation/payment calls or deployment.

## Verbatim source verification

- `public/discovery-consolidated-draft.html:3560-3575` → `public/portraits-simplified.next.html:3562-3577`: 16 lines in, 16 out; no markup deviations. Verified 2026-11-14.
- `public/pets.html:3556-3571` → `public/pets-simplified.next.html:3558-3573`: 16 lines in, 16 out; no markup deviations. Verified 2026-11-14.
- `public/groups.html:6034-6042` → `public/groups-simplified.next.html:6036-6044`: 9 lines in, 9 out; no markup deviations. Verified 2026-11-14.

Existing mobile-ux code supplies icons and header; native renderAspects/chooseAspect handlers remain authoritative. The existing limestone CSS background is reused without duplicating the embedded image. Only isolated adapters/presentation and tests change; Classic source bytes remain intact.

14 focused tests and 21 Chromium gallery/Shape scenarios passed across all three series and seven viewport sizes. Tests cover initial disabled state, explicit selection, exact border color, absent circular marker, assets, Back and downstream checkpoint. Production build passed. Photo/error fixtures are local UI test state; no authenticated backend generation tests were performed. The older worlds browser suite was adapted but not rerun in full.

Screenshots: `.temp/stage-c-worlds/{series}-shape-{width}x{height}.png`. Build log: `.temp/stage-c-worlds/shape-build.log`. No deployment or Production changes.
