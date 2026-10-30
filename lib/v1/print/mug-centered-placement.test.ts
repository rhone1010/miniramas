import { it, expect } from 'vitest'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import { buildMugPanorama, mockupInputFor } from './product-layout'
import { MUG_PANORAMA, MUG_PANORAMA_CENTERED, mugPanoramaPlacement } from './production-profiles'
import { profileFor } from './upscale/profiles'

it('new panorama print and mockup keep the centered original; legacy 734px placement stays frozen', async () => {
  // Existing NB2.1 output for the local before/after report; a deterministic 21:9 pattern in CI.
  const original = await fs.readFile('.temp/mug-beauty-review/groups_219_jade_10/original.png').catch(async () =>
    sharp(Buffer.from('<svg width="2100" height="900" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"><stop stop-color="#134960"/><stop offset="1" stop-color="#da9e40"/></linearGradient></defs><rect width="2100" height="900" fill="url(#g)"/><rect x="1000" y="100" width="100" height="700" fill="#efebe4"/></svg>')).png().toBuffer())
  const expected = await sharp(original).resize(2670,1110,{fit:'cover',position:'centre',kernel:'lanczos3'}).png().toBuffer()
  const after = await buildMugPanorama(original,1,MUG_PANORAMA_CENTERED)
  const raw = async (b:Buffer) => sharp(b).removeAlpha().raw().toBuffer()
  expect(await sharp(after).metadata()).toMatchObject({width:2670,height:1110})
  expect((await raw(after)).equals(await raw(expected))).toBe(true) // every pixel: no roll, seam, duplication, rotation or rearrangement
  const preview = await mockupInputFor('mug',original,{mugLayout:MUG_PANORAMA_CENTERED})
  expect((await raw(preview)).equals(await raw(await sharp(original).resize(1335,555,{fit:'cover',position:'centre',kernel:'lanczos3'}).png().toBuffer()))).toBe(true)
  expect(mugPanoramaPlacement(MUG_PANORAMA_CENTERED)).toMatchObject({layoutVersion:4,rollPx:0,pictureCenterFileX:1335,joinFileX:0})
  const job:any={id:'test',finish:'mug',size:'11oz',sku:'GLOBAL-MUG-W',settings_snapshot:{layout:MUG_PANORAMA_CENTERED}}
  const profile=profileFor(job),prepared=await profile.prepare({job,source:original,ppi:300})
  expect(prepared.working.equals(original)).toBe(true);expect(prepared.outpainted).toBe(false)
  const final=await profile.finish({job,image:original,upscaled:false,targetMp:8} as any)
  expect(final.expected).toEqual({w:2670,h:1110})
  const actualJpeg=await raw(final.jpeg),reference=await raw(expected)
  let difference=0;for(let i=0;i<reference.length;i++)difference+=Math.abs(actualJpeg[i]-reference[i])
  expect(difference/reference.length).toBeLessThan(3) // only JPEG encoding loss in the manufacturing file
  const before=await buildMugPanorama(expected,1,MUG_PANORAMA)
  const legacy=await raw(before),unchanged=await raw(expected)
  for(const x of [0,733,734,1335,2069,2669])for(const y of [0,555,1109]){
    const dst=(y*2670+x)*3,src=(y*2670+(x-734+2670)%2670)*3
    expect(legacy.subarray(dst,dst+3)).toEqual(unchanged.subarray(src,src+3))
  }
  expect(mugPanoramaPlacement()).toMatchObject({layoutVersion:3,rollPx:734,pictureCenterFileX:2069})
  if(process.env.MUG_PLACEMENT_REPORT){
    await fs.mkdir('.temp/mug-centered-placement',{recursive:true})
    await Promise.all([fs.writeFile('.temp/mug-centered-placement/original.png',original),fs.writeFile('.temp/mug-centered-placement/before.png',before),fs.writeFile('.temp/mug-centered-placement/after.png',after),fs.writeFile('.temp/mug-centered-placement/print-2670x1110.jpg',final.jpeg),fs.writeFile('.temp/mug-centered-placement/mockup-input.png',preview)])
  }
},30000)
