import { it, expect, vi } from 'vitest'
import fs from 'node:fs'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'

function helper(fetch: any, mode: boolean | null = true) {
  const values = new Map()
  const context = vm.createContext({ fetch, crypto: webcrypto, TextEncoder, Map,
    sessionStorage: { getItem: (k: string) => values.get(k), setItem: (k: string,v: string) => values.set(k,v), removeItem: (k: string) => values.delete(k) },
    betaReady: Promise.resolve(mode),
  })
  const code = fs.readFileSync('public/studio-beta.next.js','utf8').replace(/^import[^\n]+\n/,'').replace('export { betaReady };','').replace('export function','function')
  vm.runInContext(code + '\nglobalThis.craft = craftBetaPortfolio;',context)
  return context
}
const payload = { series: 'portraits', selectedEffectIds: ['bronze'], sourceImageRef: 'test-source' }
it('concurrent clicks share one request and retries reuse the same request ID', async () => {
  const fetch = vi.fn().mockRejectedValueOnce(Error('connection lost')).mockResolvedValue({ ok:true, json:async()=>({ beta:true,portfolioId:'pf' }) })
  const c = helper(fetch)
  const first = c.craft(payload); expect(c.craft(payload)).toBe(first)
  await expect(first).rejects.toThrow('connection lost')
  await c.craft(payload)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(JSON.parse(fetch.mock.calls[0][1].body).requestId).toBe(JSON.parse(fetch.mock.calls[1][1].body).requestId)
})
it.each([false,null])('client refuses free submission when runtime config is %s', async mode => {
  const fetch = vi.fn(); await expect(helper(fetch,mode).craft(payload)).rejects.toThrow(); expect(fetch).not.toHaveBeenCalled()
})
it.each(['discovery-consolidated-draft.next.html','pets.next.html','discovery-consolidated-draft.html','pets.html'])('%s beta Craft opens existing Collection without Stripe', async file => {
  const html = fs.readFileSync('public/'+file,'utf8')
  const code = html.slice(html.indexOf('async function startCheckout(){'),html.indexOf('/* PAID IN THE MODAL.')).replace("import('/studio-beta.next.js')",'Promise.resolve(betaStudioStub)')
  const btn = { disabled:false,textContent:'Craft',classList:{ add:vi.fn(),remove:vi.fn() } }
  const c = vm.createContext({ document: { getElementById:(id:string)=>id==='btnCraft'?btn:null }, console,
    LitenSubjectGate:{pending:false,blocked:false}, ME:{id:'owner'}, SRC_B64:'photo', SELECTED:[{key:'bronze'}],VALID_SIZES:[1,4,8,16], requirePhoto:()=>false,openSlots:()=>0,
    POSE:'as_photographed',ASPECT:'landscape',SUBJECT:null,aspectRatioOf:()=> '4:3',window:{ location:{origin:'http://localhost',pathname:'/studio'} },SERVER_OFFER:null,SIZE_PRICE:{1:2.99},
    betaStudioStub:{ betaReady:Promise.resolve(true),craftBetaPortfolio:vi.fn().mockResolvedValue({beta:true,portfolioId:'pf'}) },
    resetCraftBtn:vi.fn(()=>{btn.disabled=false}),beginPaidRun:vi.fn(),showCheckoutError:vi.fn(), loadStripeJs:vi.fn(),fetch:vi.fn(),act:vi.fn(),
  })
  vm.runInContext(code,c); await c.startCheckout()
  expect(c.beginPaidRun).toHaveBeenCalledWith(expect.objectContaining({portfolioId:'pf',effectIds:['bronze']}))
  expect(c.loadStripeJs).not.toHaveBeenCalled(); expect(c.fetch).not.toHaveBeenCalled(); expect(btn.disabled).toBe(false)
})
it('Groups beta Craft opens existing Collection before any checkout modal or Stripe code', async () => {
  const html = fs.readFileSync('public/groups.html','utf8')
  const code = html.slice(html.indexOf('  var BETA_STUDIO_PENDING = false;'),html.indexOf('// ── Checkout modal DOM binding')).replace("import('/studio-beta.next.js')",'Promise.resolve(betaStudioStub)')
  const c = vm.createContext({ groupsShapeAllowed:()=>true, SRC:{subjectCount:4,b64:'photo'},ASPECT:'3:2',validCollection:()=>true,
    QUEUE:[{effectId:'marionettes',siloId:'toys'}],reviewItems:()=>[{key:'toys:marionettes'}],keyOf:(s:string,e:string)=>s+':'+e,ME:{id:'owner'},
    betaStudioStub:{betaReady:Promise.resolve(true),craftBetaPortfolio:vi.fn().mockResolvedValue({beta:true,portfolioId:'pf'})},
    beginGroupsPaidRun:vi.fn(),groupsNotice:vi.fn(),loadStripeJs:vi.fn(),document:{getElementById:vi.fn()},
  })
  vm.runInContext(code,c); await c.beginPurchase({count:1},true)
  expect(c.beginGroupsPaidRun).toHaveBeenCalledWith('pf',['marionettes'])
  expect(c.loadStripeJs).not.toHaveBeenCalled(); expect(c.document.getElementById).not.toHaveBeenCalled()
})
