// lib/v1/shared/mug-panorama.ts
//
// THE DIRECT 21:9 MUG GENERATION (validated 2026-10-29 by the 150-effect NB2.1 experiment): the series' own effect prompt, unchanged, plus ONE shared modifier, requested from NB2.1 once at 21:9
// and 1K. One panoramic picture. No square generation first, no outpainting, no seam blending, no inpainting, no duplicated two-sided artwork. Pure data and one string function, so the three
// series generators, the Gift request builder and the tests all read the same text.

/** The approved modifier. Exact text: never reworded, trimmed or re-punctuated. */
export const MUG_PANORAMA_MODIFIER = 'place the image centered in this 21:9 aspect ratio artwork. fill the background with matching textures without creating new subjects. make the background compatible but not distracting from the main artwork and subjects. make sure the artwork takes up 95% of the vertical height of the image. fill the entire image. do not panel with borders.'

/** What the model is asked for. One call, so a failed likeness score never triggers a second generation. */
export const MUG_PANORAMA_REQUEST = { aspect: '21:9', resolution: '1K', maxAttempts: 1 } as const

/**
 * The mug-specific bronze correction (Portraits and Groups only). The standard bronze effects stand the sculpture on a pedestal or base, which on a wrap reads as a plinth sitting on the mug's rim.
 * These sentences replace exactly that sentence of the AUTHORITATIVE effect prompt, at generation time; the effect definitions themselves are not changed. If the authoritative text ever changes so the
 * sentence is no longer found, the generation FAILS (never silently ships a pedestal).
 */
export const MUG_PANORAMA_BRONZE: Partial<Record<'portraits' | 'groups', readonly [from: string, to: string]>> = {
  portraits: [
    'The sculpture stands on a weathered granite pedestal. Only a suggestion of the pedestal is visible below; the sculpture, not the plaza, dominates the photograph.',
    'The sculpture is integrated naturally into the civic plaza itself, with no pedestal, plinth, stone base or display platform: the bronze figure and its surroundings share the same ground. The sculpture, not the plaza, dominates the photograph.',
  ],
  groups: [
    'on a substantial pale marble base in an elegant sculpture garden',
    'integrated naturally into an elegant sculpture garden, with no pedestal, plinth, marble or stone base, or display platform',
  ],
}

/** The prompt NB2.1 receives for a mug panorama: the authoritative effect prompt (with the bronze correction where it applies), a blank line, the modifier. */
export function mugPanoramaPrompt(series: 'portraits' | 'pets' | 'groups', effectId: string, authoritativePrompt: string): string {
  let prompt = authoritativePrompt
  const fix = effectId === 'bronze' && series !== 'pets' ? MUG_PANORAMA_BRONZE[series] : undefined
  if (fix) {
    if (!prompt.includes(fix[0])) throw new Error('mug_bronze_override_not_found')
    prompt = prompt.replace(fix[0], fix[1])
  }
  return `${prompt}\n\n${MUG_PANORAMA_MODIFIER}`
}
