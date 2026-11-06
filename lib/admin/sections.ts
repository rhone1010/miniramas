// lib/admin/sections.ts
//
// Which Admin sections the operator has opened or closed. Stored in this browser only (localStorage), exactly like the theme: it is
// a viewing preference, not data. Only an explicit choice is stored; a section the operator never touched follows its default.
// Every read and write is guarded, because storage can be blocked (private windows) and must never break the page.

export const SECTIONS_KEY = 'liten.admin.sections'
export type SectionPrefs = Record<string, boolean>
const MAX_ENTRIES = 300

/** Accepts only a plain object of string -> boolean; anything else (corrupt, hand-edited, another app's value) is ignored. */
export function parsePrefs(raw: string | null | undefined): SectionPrefs {
  if (!raw) return {}
  try {
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: SectionPrefs = {}
    for (const [k, b] of Object.entries(v as Record<string, unknown>)) {
      if (typeof b === 'boolean' && k.length > 0 && k.length <= 80) out[k] = b
      if (Object.keys(out).length >= MAX_ENTRIES) break
    }
    return out
  } catch { return {} }
}

export function readPrefs(): SectionPrefs {
  try { return parsePrefs(window.localStorage.getItem(SECTIONS_KEY)) } catch { return {} }
}
export function storePrefs(p: SectionPrefs): void {
  try { window.localStorage.setItem(SECTIONS_KEY, JSON.stringify(p)) } catch { /* storage blocked: the choice lasts for this visit only */ }
}
export const isSectionOpen = (p: SectionPrefs, id: string, def: boolean) => (id in p ? p[id] : def)
