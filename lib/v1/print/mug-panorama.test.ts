// The 21:9 mug panorama layout (mug_panorama_21x9): ONE picture is the whole GLOBAL-MUG-W file (2670 x 1110), rolled so its subjects sit on the face a right-handed mug shows. Nothing is panelled,
// duplicated, mirrored, blurred, extended or cropped; a picture of another shape is refused; every earlier mug layout is unchanged. Real image processing, no network.

import { describe, it, expect } from 'vitest'
import sharp from 'sharp'
import { MUG, MUG_PANORAMA, mugPanoramaGuides, MUG_PANORAMA_ASPECT, MUG_PANORAMA_SHAPE, MUG_SINGLE_PANEL_V2, isMugPanoramaShape, mugPanoramaPlacement, mugViewShift } from './production-profiles'
import { buildMugPanorama, mockupInputFor, mugQaRegion, buildMugSinglePanel } from './product-layout'
import { profileFor } from './upscale/profiles'

/** A picture with a different colour in every region so any roll, flip, panel or wash changes pixels. */
async function picture(w: number, h: number) {
  const raw = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 3; raw[o] = Math.round(x * 255 / w); raw[o + 1] = Math.round(y * 255 / h); raw[o + 2] = ((x >> 4) ^ (y >> 4)) * 9 & 255 }
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer()
}
const px = async (img: Buffer) => sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const at = (r: { data: Buffer; info: { width: number } }, x: number, y: number) => { const o = (y * r.info.width + x) * 3; return [r.data[o], r.data[o + 1], r.data[o + 2]] }

describe('the geometry', () => {
  it('is the whole lab file: 2670 x 1110, the same ratio as an 89 x 37 grid, recorded with the picture\'s centre on the visible face', () => {
    expect(MUG_PANORAMA_SHAPE).toEqual({ w: 2670, h: 1110 }); expect(MUG_PANORAMA).toBe('mug_panorama_21x9'); expect(MUG_PANORAMA_ASPECT * 37).toBeCloseTo(89, 9)
    const p = mugPanoramaPlacement(); expect(p).toMatchObject({ layout: 'mug_panorama_21x9', layoutVersion: 3, composition: 'panorama', face: 'front', handle: 'right', pictureCenterFileX: 2069, rollPx: 734, rectPx: { x: 0, y: 0, w: 2670, h: 1110 }, viewRectPx: { x: 0, y: 0, w: 1335, h: 555 } })
  })
  it('the roll is derived from the template guides, not a literal: the right-handed face (2069) minus the picture middle (1335); it agrees with the number the earlier full-wrap layout recorded', async () => {
    const g = mugPanoramaGuides()
    expect(g).toMatchObject({ rollPx: 734, joinFileX: 734, pictureMiddle: 1335, rightFace: 2069, leftFace: 598, joinFace: 'left_handed', joinOffsetFromLeftFacePx: 136 })
    expect(g.rollPx).toBe(MUG.faceCentersX[1] - MUG.wrap.w / 2); expect(g.rollPx).toBe(MUG.fullWrap.rollPx)
    // the join is half a turn from the subjects whatever the roll, so it is on the other face: the two faces are about half a turn apart
    expect(g.joinHalfTurnFromSubjectPx).toBe(1335); expect(Math.abs(((g.joinFileX - g.rightFace + 2670 * 2) % 2670) - 1335)).toBe(0)
    expect(Math.abs((MUG.faceCentersX[1] - MUG.faceCentersX[0]) - 1335)).toBeLessThan(150)
  })
  it('the join is where the picture own edges meet in the file: the left and right edges of the picture are adjacent pixels there, and nothing is blended or moved', async () => {
    const pic = await picture(1602, 666), file = await px(await buildMugPanorama(pic, 1)), whole = await px(await sharp(pic).resize(2670, 1110, { kernel: 'lanczos3' }).png().toBuffer())
    for (const y of [10, 555, 1100]) {
      expect(at(file, 733, y).every((v, i) => Math.abs(v - at(whole, 2669, y)[i]) <= 1), `file 733 is picture right edge, row ${y}`).toBe(true)
      expect(at(file, 734, y).every((v, i) => Math.abs(v - at(whole, 0, y)[i]) <= 1), `file 734 is picture left edge, row ${y}`).toBe(true)
    }
    const p = mugPanoramaPlacement() as Record<string, unknown>; expect(p).toMatchObject({ joinFileX: 734, joinFace: 'left_handed', joinOffsetFromFaceCenterPx: 136 })   // said plainly in the record, never claimed hidden
  })
  it('claims no unverified clearance: no unprinted band, no handle margin, no 360-degree coverage', () => {
    const p = mugPanoramaPlacement() as Record<string, unknown>
    for (const k of ['unprintedMargin', 'handleClearance', 'printable', 'coverage360', 'marginPx']) expect(p[k], k).toBeUndefined()
    expect(MUG.unverified.length).toBeGreaterThan(0)                                                                                     // the list of what is NOT known is still there
  })
  it('recognises its shape within 0.3% and no other', () => {
    expect(isMugPanoramaShape(2670, 1110)).toBe(true); expect(isMugPanoramaShape(1602, 666)).toBe(true); expect(isMugPanoramaShape(1584, 672)).toBe(false); expect(isMugPanoramaShape(1034, 1034)).toBe(false); expect(isMugPanoramaShape(0, 0)).toBe(false)
  })
})

describe('the lab file', () => {
  it('is the picture whole across the file, rolled by 734 px so the picture\'s middle is at x = 2069; the two ends of the picture meet at x = 734; no pixel is white, blurred or mirrored', async () => {
    const pic = await picture(1602, 666), file = await px(await buildMugPanorama(pic, 1)), whole = await px(await sharp(pic).resize(2670, 1110, { kernel: 'lanczos3' }).png().toBuffer())
    expect(file.info).toMatchObject({ width: 2670, height: 1110 })
    for (const [x, y] of [[2069, 555], [2069, 5], [2069, 1100], [10, 10], [2660, 1100], [1000, 400]]) {
      const src = ((x - 734) % 2670 + 2670) % 2670; const a = at(file, x, y), b = at(whole, src, y)
      expect(a.every((v, i) => Math.abs(v - b[i]) <= 1), `file (${x},${y}) is picture (${src},${y})`).toBe(true)
    }
    let off = 0, n = 0; for (let i = 0; i < file.data.length; i += 331) { if (file.data[i] >= 250 && file.data[i + 1] >= 250 && file.data[i + 2] >= 250) off++; n++ }; expect(off / n).toBeLessThan(0.02)          // the whole file carries picture
  })
  it('refuses a picture of any other shape instead of squeezing, cropping or extending it', async () => {
    for (const [w, h] of [[1034, 1034], [1584, 672], [1500, 1000]]) await expect(buildMugPanorama(await picture(w, h), 1), `${w}x${h}`).rejects.toThrow('mug_picture_shape_mismatch')
  })
  it('the real mug profile builds it from the layout recorded on the approved composition, and the whole file is its QA region', async () => {
    const pic = await picture(1602, 666), job: any = { id: 'j', finish: 'mug', size: '11oz', sku: 'GLOBAL-MUG-W', settings_snapshot: { layout: MUG_PANORAMA } }, profile = profileFor(job)
    const prep = await profile.prepare({ job, source: pic, ppi: 300 })
    expect(prep).toMatchObject({ width: 1602, height: 666, outpainted: false, requiredFront: { w: 2670, h: 1110 } })
    const fin = await profile.finish({ job: { ...job, input_w: 1602, input_h: 666, required_front_w: 2670, required_front_h: 1110 }, image: pic, upscaled: false, targetMp: 8 } as any)
    expect(await sharp(fin.jpeg).metadata()).toMatchObject({ width: 2670, height: 1110 }); expect(fin.expected).toEqual({ w: 2670, h: 1110 })
    expect(await sharp(await profile.qaRegion({ job, final: fin.jpeg } as any)).metadata()).toMatchObject({ width: 2670, height: 1110 })
    expect(await sharp(await mugQaRegion(fin.jpeg, 'square', MUG_PANORAMA)).metadata()).toMatchObject({ width: 2670, height: 1110 })
  })
})

describe('the view the preview and the browser beauty shot use', () => {
  it('is the picture itself at 1335 x 555 (the roll that puts the visible face in the middle cancels the roll the file was built with)', async () => {
    expect((734 * 0.5 + mugViewShift(0.5)) % 1335).toBe(0)
    const pic = await picture(1602, 666), view = await px(await mockupInputFor('mug', pic, { mugLayout: MUG_PANORAMA })), whole = await px(await sharp(pic).resize(1335, 555, { kernel: 'lanczos3' }).png().toBuffer())
    expect(view.info).toMatchObject({ width: 1335, height: 555 })
    let diff = 0, n = 0; for (let i = 0; i < view.data.length; i += 97) { diff += Math.abs(view.data[i] - whole.data[i]); n++ }; expect(diff / n).toBeLessThan(3)
  })
})

describe('every earlier mug layout is exactly what it was', () => {
  it('the single panel (v2) and a picture with no layout recorded still build their own files; the panorama is chosen by the recorded layout only', async () => {
    const square = await picture(1034, 1034), single = await px(await buildMugSinglePanel(square, 1, MUG_SINGLE_PANEL_V2)); expect(single.info).toMatchObject({ width: 2670, height: 1110 }); expect(at(single, 100, 100)).toEqual([255, 255, 255])
    const job: any = { id: 'j', finish: 'mug', size: '11oz', sku: 'GLOBAL-MUG-W', settings_snapshot: { layout: 'mug_single_panel_v2' } }, profile = profileFor(job)
    const fin = await profile.finish({ job: { ...job, input_w: 1034, input_h: 1034, required_front_w: 1034, required_front_h: 1034 }, image: square, upscaled: false, targetMp: 8 } as any)
    const raw = await px(fin.jpeg); expect(at(raw, 100, 100).every(v => v >= 250)).toBe(true); expect(at(raw, 2069, 555).some(v => v < 250)).toBe(true)          // white except the one panel, as before
  })
})
