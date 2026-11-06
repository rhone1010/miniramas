import { expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import fs from 'node:fs'

const notice = await import('../public/gift-wizard/preview-only.next.js')
it('shows approved copy once on product review, preserves artwork, and removes it in normal mode', () => {
  const doc = new JSDOM('<div id="screen"><img id="art" src="/existing-art.jpg"></div>').window.document
  const art = doc.getElementById('art')
  for (const mode of [true, null]) {
    notice.mountPreviewOnlyNotice(mode, 'generation', doc)
    notice.mountPreviewOnlyNotice(mode, 'generation', doc)
    expect(doc.querySelectorAll('#gift-preview-only')).toHaveLength(1)
    expect(doc.getElementById('gift-preview-only-title')?.textContent).toBe('Gifts Are Temporarily Unavailable for Purchase')
    expect(doc.getElementById('art')).toBe(art)
  }
  notice.mountPreviewOnlyNotice(false, 'generation', doc)
  expect(doc.getElementById('gift-preview-only')).toBeNull()
  notice.mountPreviewOnlyNotice(true, 'photo', doc)
  expect(doc.getElementById('gift-preview-only')).toBeNull()
})
it('keeps existing friendly failure presentation instead of exposing provider diagnostics', () => {
  const wizard = fs.readFileSync('public/gift-wizard/wizard.next.js', 'utf8')
  expect(wizard).toContain('Crafting did not finish')
  const review = wizard.slice(wizard.indexOf('function renderProductGeneration()'), wizard.indexOf('function renderCompositionAcceptance()'))
  expect(review).not.toMatch(/g\??\.error/)
})
