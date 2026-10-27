// Test helper. A Gift batch is now exactly the effects the customer selected (nothing is filled in), so a test names the effects it asks for:
// set n of a series, in catalog order, six at a time by default (set 1 is the first six live effects, set 2 the next six, as the old automatic fill produced).
import { liveEffectIds } from './effects'
import type { Series } from './types'

export const effectsFor = (n: number, series: Series = 'portraits', size = 6): string[] => liveEffectIds(series).slice((n - 1) * size, n * size)
