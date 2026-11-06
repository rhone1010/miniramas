import { describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import { readFileSync } from 'node:fs'
const source = readFileSync('public/free-beta.next.js', 'utf8').replace(/export /g, '')
const settle = () => new Promise(resolve => setTimeout(resolve, 0))
async function page(mode: boolean | null) {
  const dom = new JSDOM('<a href="/cart">Cart</a><button id="pay" style="display:inline-flex">Checkout</button><button id="craft">Craft My Preview</button><button id="save" data-beta-save="true">Save My Gift</button><button id="more">Create Another Version</button><a href="/collection">My Collection</a>', { runScripts: 'outside-only', url: 'http://local.test' })
  dom.window.fetch = vi.fn().mockResolvedValue({ ok: mode !== null, json: async () => ({ freeBetaMode: mode }) }) as any
  dom.window.eval(source)
  await settle()
  return dom
}
describe('beta commerce controls', () => {
  it('hides and blocks payment controls, including dynamically inserted controls, while preserving crafting and saving', async () => {
    const dom = await page(true), d = dom.window.document, click = vi.fn()
    const pay = d.querySelector('#pay') as HTMLButtonElement
    pay.addEventListener('click', click); pay.click()
    expect(click).not.toHaveBeenCalled(); expect(pay.hidden).toBe(true)
    for (const id of ['craft', 'save', 'more']) expect((d.getElementById(id) as HTMLElement).hidden).toBe(false)
    expect((d.querySelector('a[href="/collection"]') as HTMLElement).hidden).toBe(false)
    const dynamic = d.createElement('button'); dynamic.textContent = 'Six More · $2.99'; d.body.append(dynamic)
    await settle(); expect(dynamic.hidden).toBe(true)
    pay.hidden = false; pay.style.display = 'block'; await settle(); expect(pay.hidden).toBe(true); expect(pay.style.display).toBe('none')
    dom.window.close()
  })
  it('restores normal payment actions and their original display when the flag is off', async () => {
    const dom = await page(false), pay = dom.window.document.querySelector('#pay') as HTMLButtonElement, click = vi.fn()
    pay.addEventListener('click', click); pay.click()
    expect(click).toHaveBeenCalledOnce(); expect(pay.hidden).toBe(false); expect(pay.style.display).toBe('inline-flex')
    dom.window.close()
  })
  it('fails closed for commerce if runtime configuration cannot be read', async () => {
    const dom = await page(null)
    expect((dom.window.document.querySelector('#pay') as HTMLElement).hidden).toBe(true)
    expect((dom.window.document.querySelector('#craft') as HTMLElement).hidden).toBe(false)
    dom.window.close()
  })
})
