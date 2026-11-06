'use client'

// app/admin/collapsible.tsx
//
// Collapsible Admin sections. A section's header is a button: click to open or close it. Closed, it shows only its title and a short
// summary (the essential numbers or status badges). The choice is remembered between visits (lib/admin/sections.ts). Expand all and
// Collapse all act on the sections on the current tab. Content stays mounted while closed (hidden), so a search box or a loaded
// explorer keeps its state.

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { isSectionOpen, readPrefs, storePrefs, type SectionPrefs } from '@/lib/admin/sections'

type Ctx = {
  prefs: SectionPrefs
  toggle: (id: string, def: boolean) => void
  setAll: (open: boolean) => void
  open: (id: string) => void
  register: (id: string) => () => void
}
const SectionsCtx = createContext<Ctx | null>(null)

export function SectionsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<SectionPrefs>({})
  const registry = useRef(new Set<string>())
  // Read the saved choices after the first paint, so the server and browser render the same markup.
  useEffect(() => { setPrefs(readPrefs()) }, [])

  const commit = useCallback((fn: (p: SectionPrefs) => SectionPrefs) => {
    setPrefs(p => { const next = fn(p); storePrefs(next); return next })
  }, [])
  const value = useMemo<Ctx>(() => ({
    prefs,
    toggle: (id, def) => commit(p => ({ ...p, [id]: !isSectionOpen(p, id, def) })),
    setAll: open => commit(p => { const next = { ...p }; for (const id of registry.current) next[id] = open; return next }),
    open: id => commit(p => ({ ...p, [id]: true })),
    register: id => { registry.current.add(id); return () => { registry.current.delete(id) } },
  }), [prefs, commit])
  return <SectionsCtx.Provider value={value}>{children}</SectionsCtx.Provider>
}

export function useSections(): Ctx | null { return useContext(SectionsCtx) }

/** If an element sits inside a closed section, open that section (and any closed one around it). Returns true when something was opened. */
export function revealElement(ctx: Ctx | null, el: Element | null): boolean {
  if (!ctx || !el) return false
  let opened = false
  // The target may be a section itself (an anchor on the section): open its own body too.
  if (el.classList.contains('sec')) {
    const own = el.querySelector(':scope > .sec-body[hidden]')
    const ownId = own?.getAttribute('data-sec')
    if (ownId) { ctx.open(ownId); opened = true }
  }
  let hidden = el.closest('.sec-body[hidden]')
  while (hidden) {
    const id = hidden.getAttribute('data-sec')
    if (!id) break
    ctx.open(id); opened = true
    hidden = hidden.parentElement?.closest('.sec-body[hidden]') ?? null
  }
  return opened
}

export function Section({
  id, title, summary, defaultOpen = true, anchor, children, tone,
}: { id: string; title: string; summary?: ReactNode; defaultOpen?: boolean; anchor?: string; children: ReactNode; tone?: 'bad' | 'warn' | 'ok' }) {
  const ctx = useContext(SectionsCtx)
  const bodyId = useId()
  useEffect(() => ctx?.register(id), [ctx, id])      // eslint-disable-line react-hooks/exhaustive-deps
  const open = ctx ? isSectionOpen(ctx.prefs, id, defaultOpen) : defaultOpen
  return (
    <section className={`sec${open ? ' open' : ''}${tone ? ` tone-${tone}` : ''}`} id={anchor}>
      <h2 className="sec-h">
        <button type="button" className="sec-btn" aria-expanded={open} aria-controls={bodyId} onClick={() => ctx?.toggle(id, defaultOpen)}>
          <svg className="sec-chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span className="sec-title">{title}</span>
          {summary != null && <span className="sec-sum">{summary}</span>}
        </button>
      </h2>
      <div className="sec-body" id={bodyId} data-sec={id} hidden={!open}>{children}</div>
    </section>
  )
}

export function SectionControls() {
  const ctx = useContext(SectionsCtx)
  if (!ctx) return null
  return (
    <div className="sec-ctl" role="group" aria-label="Sections">
      <button type="button" className="btn ghost small" onClick={() => ctx.setAll(true)}>Expand all</button>
      <button type="button" className="btn ghost small" onClick={() => ctx.setAll(false)}>Collapse all</button>
    </div>
  )
}
