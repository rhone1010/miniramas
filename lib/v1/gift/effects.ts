// lib/v1/gift/effects.ts
//
// Which effects a Gift Wizard batch may use, per series, and the validation of the effects the customer selected (1 to 6, never filled in for them).
// Reads the existing engine catalogs, so no effect list is restated here:
//   portraits  lib/v1/portraits/effect-registry.ts  (silo order, only body 'live', gendered variants collapsed as the wizard does)
//   pets       lib/v1/pets/pets-discovery-data.json  (the Discovery order) intersected with PETS_35 (what the engine can render)
//   groups     lib/v1/groups/groups-effects.ts       (single-photo effects only: a wizard session has one photograph)
// Groups' room order lives in the generated public/groups-registry.js, which server code cannot import, so Groups fills
// in catalog order. The browser still shows its own registry order.

import { SILOS, EFFECTS, isOfferable, isVariantId } from '../portraits/effect-registry'
import petsDiscovery from '../pets/pets-discovery-data.json'
import { PETS_35 } from '../pets/pets-catalog-35'
import { GROUPS_EFFECTS, GROUPS_EFFECT_IDS } from '../groups/groups-effects'
import { BATCH_SIZE, MIN_BATCH_SIZE } from './policy'
import type { Series } from './types'

export class EffectSelectionError extends Error {
  constructor(public code: 'invalid_effect_selection' | 'effect_already_used') { super(code) }
}

/** The effects a series can use right now, in catalog order. */
export function liveEffectIds(series: Series): string[] {
  if (series === 'portraits') {
    const live = EFFECTS.filter(isOfferable)
    const ids = new Set(live.map(e => e.id))
    const bySilo = SILOS.flatMap(s => live.filter(e => e.category === s.id))
    // A gendered variant (x_woman) collapses into its base (x) when both exist: one tile, resolved by the subject later.
    // Explicit pairs (union_soldier / southern_belle) collapse the same way: the woman side never takes a tile of its own.
    return bySilo.map(e => e.id).filter(id => !(isVariantId(id) && ids.has(EFFECTS.find(e => e.id === id)?.variantOf ?? id.slice(0, -6))))
  }
  if (series === 'pets') {
    return (petsDiscovery.effects as Array<{ id: string; body: string }>).filter(e => e.body === 'live' && Object.hasOwn(PETS_35, e.id)).map(e => e.id)
  }
  return GROUPS_EFFECT_IDS.filter(id => GROUPS_EFFECTS[id].intake === 'group_photo')
}

/**
 * Explicit selection. The customer picks 1 to 6 effects and the batch is exactly those, in the order given: nothing is added, so nothing unrequested is
 * generated or spent. Fewer than one, more than six, a repeat within the request, or an effect this series cannot use is invalid_effect_selection;
 * an effect already used in this session is effect_already_used.
 */
export function selectEffects(series: Series, picked: readonly string[] | undefined, used: readonly string[]): string[] {
  const live = liveEffectIds(series)
  const chosen = [...(picked ?? [])]
  if (chosen.length < MIN_BATCH_SIZE || chosen.length > BATCH_SIZE || new Set(chosen).size !== chosen.length || chosen.some(id => typeof id !== 'string' || !live.includes(id))) {
    throw new EffectSelectionError('invalid_effect_selection')
  }
  const usedSet = new Set(used)
  if (chosen.some(id => usedSet.has(id))) throw new EffectSelectionError('effect_already_used')
  return chosen
}

export const remainingEffectCount = (series: Series, used: readonly string[]) => liveEffectIds(series).filter(id => !used.includes(id)).length
