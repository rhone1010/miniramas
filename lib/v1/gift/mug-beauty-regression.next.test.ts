import { it, expect } from 'vitest'
import sharp from 'sharp'
import { createRequire } from 'node:module'
import path from 'node:path'
const adapter = createRequire(import.meta.url)(path.join(process.cwd(), 'tools/product-scenes/adapter.next.cjs'))
it('legacy mug previews use the upright beauty scene and preserve its background and handle', async () => {
 const artwork = await sharp({create:{width:1335,height:555,channels:3,background:'#6a483a'}}).png().toBuffer()
 const result = await adapter.renderScene({sceneId:'ceramic-mug',productFamily:'mug',artworkId:'test',artwork})
 expect(result.metadata.photograph).toBe('product_beauty_mug.jpeg')
 expect([result.width,result.height]).toEqual([2048,2048])
 const base = await sharp('public/gift-wizard/beauty-scenes/mug/product_beauty_mug.jpeg').ensureAlpha().raw().toBuffer()
 const mask = await sharp('public/gift-wizard/beauty-scenes/mug/artwork-mask.svg').ensureAlpha().raw().toBuffer()
 const out = await sharp(result.png).ensureAlpha().raw().toBuffer()
 let changed = 0
 for(let i=0;i<out.length;i+=4){
  if(mask[i]===0 || mask[i+3]===0){if(!out.subarray(i,i+4).equals(base.subarray(i,i+4)))throw Error('background or handle changed')}
  else if(!out.subarray(i,i+3).equals(base.subarray(i,i+3)))changed++
 }
 expect(changed).toBeGreaterThan(100000)
 expect(result.templateRevision).toBe(adapter.revision('ceramic-mug'))
})

it('the fallback renders the same upright scene and uses its revision', async () => {
 const { realMockupRenderer, realSceneRenderer } = await import('./mockup-real')
 const artwork = await sharp({create:{width:1335,height:555,channels:3,background:'#6a483a'}}).png().toBuffer()
 const direct = await realSceneRenderer.render({sceneId:'ceramic-mug',productFamily:'mug',artworkId:'test',artwork})
 const fallback = await realMockupRenderer.render({templateId:'ceramic-mug',productFamily:'mug',size:'11oz',sku:'GLOBAL-MUG-W',artworkId:'test',artwork})
 expect(fallback.png.equals(direct.png)).toBe(true)
 expect([fallback.width,fallback.height]).toEqual([2048,2048])
 expect(await realMockupRenderer.revision('ceramic-mug')).toBe(direct.templateRevision)
})
