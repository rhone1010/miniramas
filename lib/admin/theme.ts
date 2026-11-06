// lib/admin/theme.ts
//
// Admin colour theme: Light / Dark / System. The choice is stored in the browser (localStorage) and applied as a data-theme
// attribute on <html>. "System" removes the attribute so the stylesheet's prefers-color-scheme rule decides. No imports, safe for
// the client bundle; every storage access is wrapped because storage can be unavailable (private windows, blocked site data).

export type ThemeChoice = 'light' | 'dark' | 'system'
export const THEME_KEY = 'liten.admin.theme'
export const THEME_CHOICES: ReadonlyArray<readonly [ThemeChoice, string]> = [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]

export const parseTheme = (v: unknown): ThemeChoice => (v === 'light' || v === 'dark' || v === 'system' ? v : 'system')

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>
type RootLike = { setAttribute(name: string, value: string): void; removeAttribute(name: string): void }

export function readStoredTheme(storage?: StorageLike | null): ThemeChoice {
  try { return parseTheme((storage ?? (typeof localStorage !== 'undefined' ? localStorage : null))?.getItem(THEME_KEY)) } catch { return 'system' }
}
export function storeTheme(choice: ThemeChoice, storage?: StorageLike | null): boolean {
  try { (storage ?? (typeof localStorage !== 'undefined' ? localStorage : null))?.setItem(THEME_KEY, choice); return true } catch { return false }
}
export function applyTheme(choice: ThemeChoice, root: RootLike): void {
  if (choice === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', choice)
}

/** Runs before first paint (inlined by the Admin page) so a saved Light/Dark choice never flashes the other theme. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}})()`
