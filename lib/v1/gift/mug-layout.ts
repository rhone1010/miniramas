// lib/v1/gift/mug-layout.ts
//
// WHICH MUG LAYOUT A LEGACY (six-preview) GIFT SESSION USES. Pure, no I/O: the preview, the composition and checkout all ask here, so they cannot disagree.
//
// The contract is the existing `mug_single_panel_v2` (production-profiles.ts): ONE picture, whole, on the front face, 1034 x 1034 square; white everywhere else; nothing duplicated,
// mirrored or washed. It is the layout of every NEW mug. A mug that was configured, composed, approved or bought before it keeps the layout it was made in, decided by the record,
// never by today's code:
//
//   1. the line is on an order  -> the order item's frozen layout (frozen.composition.layout when a reviewed composition was pinned, else frozen.mugLayout, which checkout records
//                                  for a newly configured mug). An item with neither is a mug sold before layouts were recorded: null, the old two-face layout.
//   2. else it has a composition -> that composition's plan.layout (none recorded = null, the old two-face layout).
//   3. else (new, unpaid, nothing made yet) -> mug_single_panel_v2.
//
// null means "the old layout". Nothing here ever changes a record.

import { MUG_SINGLE_PANEL_V2, isMugSingleLayout, mugSinglePanelPlacement, type MugSingleLayout } from '../print/production-profiles'

/** Only the legacy six-preview journey: the product-first journey has its own contract, and a Collection (owned artwork) session keeps the layout it already uses. */
export const isLegacyPreviewSession = (rec: { flow?: string | null; collection_preview_id?: string | null }): boolean => rec.flow !== 'generations' && !rec.collection_preview_id

export function legacyMugLayoutFor(i: { item?: { frozen?: unknown } | null; composition?: { plan: Record<string, unknown> } | null }): MugSingleLayout | null {
  if (i.item) {
    const f = i.item.frozen as { composition?: { layout?: unknown } | null; mugLayout?: unknown } | undefined | null
    if (isMugSingleLayout(f?.composition?.layout)) return f!.composition!.layout as MugSingleLayout
    return isMugSingleLayout(f?.mugLayout) ? f!.mugLayout : null
  }
  if (i.composition) return layoutOfPlan(i.composition.plan)
  return MUG_SINGLE_PANEL_V2
}

/** The single-panel layout a composition was made in, or null (made before layouts were recorded). */
export const layoutOfPlan = (plan: Record<string, unknown> | null | undefined): MugSingleLayout | null => (isMugSingleLayout(plan?.layout) ? (plan!.layout as MugSingleLayout) : null)

/** What a legacy mug composition's plan records, so approval, the cart, checkout and manufacturing all see the same layout and placement. (Legacy mugs are the square panel.) */
export const mugLegacyPlanFields = (layout: MugSingleLayout) => ({ layout, composition: 'square' as const, placement: mugSinglePanelPlacement('square', layout) })
