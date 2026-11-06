'use client'

// app/admin/theme-switcher.tsx
//
// Light / Dark / System, in the Admin header. The choice persists in localStorage; "System" follows the operating system.
// The initial render is always "System" so the server and browser markup agree; the saved choice is read after mount
// (the page's pre-paint script has already applied it, so there is no flash).

import { useEffect, useState } from 'react'
import { THEME_CHOICES, applyTheme, readStoredTheme, storeTheme, type ThemeChoice } from '@/lib/admin/theme'

export default function ThemeSwitcher() {
  const [choice, setChoice] = useState<ThemeChoice>('system')
  useEffect(() => { const c = readStoredTheme(); setChoice(c); applyTheme(c, document.documentElement) }, [])

  const pick = (c: ThemeChoice) => { setChoice(c); storeTheme(c); applyTheme(c, document.documentElement) }

  return (
    <div className="themesw" role="radiogroup" aria-label="Colour theme">
      {THEME_CHOICES.map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={choice === id} onClick={() => pick(id)}>{label}</button>
      ))}
    </div>
  )
}
