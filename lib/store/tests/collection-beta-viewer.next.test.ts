import { it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const js=readFileSync('public/collection-design.next.js','utf8')
const fn=js.slice(js.indexOf('async function cleanSource('),js.indexOf('async function openFull('))
it('loads owner artwork without paid unlock and caches it for download',async()=>{
 const scope:any={UNLOCKED_ART:{},fetch:vi.fn(async()=>({ok:true,blob:async()=>({})})),FileReader:class {result='data:image/png;base64,ORIGINAL';onload:any;readAsDataURL(){this.onload()}},Error,Promise,String,encodeURIComponent}
 runInNewContext(fn,scope)
 expect(await scope.cleanSource({previewId:'art',portfolioId:'portfolio',locked:false})).toBe('data:image/png;base64,ORIGINAL')
 expect(scope.fetch).toHaveBeenCalledExactlyOnceWith('/api/v1/portfolios/portfolio/art/art',{credentials:'include'})
 expect(scope.UNLOCKED_ART.art).toBe('ORIGINAL')
 await scope.cleanSource({previewId:'art',portfolioId:'portfolio',locked:false})
 expect(scope.fetch).toHaveBeenCalledTimes(1)
 await expect(scope.cleanSource({locked:true})).rejects.toThrow('locked')
})
