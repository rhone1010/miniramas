/** Display-only photography adapter. Uses the existing mugSurface compositor; never prepares a print file. */
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { mugSurface } from '../../../public/gift-wizard/mug-surface.next.js'

export const MUG_PHOTOGRAPHY_REVISION = 'glossy-ceramic-2026-11-01-v1'
export async function photographicMugViews(wrap: Buffer, maxEdge: number) {
  const photo = await sharp(await fs.readFile(path.join(process.cwd(), 'public/gift-wizard/beauty-scenes/mug/photographic/source.png'))).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const ink = await sharp(wrap).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  if (Math.abs(ink.info.width / ink.info.height / (2670 / 1110) - 1) > .003) throw new Error('mug_wrap_shape_mismatch')
  // Landmarks in the supplied blank photograph only. No manufacturing geometry or clearance is derived here.
  async function view(left: number, width: number, bodyLeft: number, bodyRight: number, handle: boolean) {
    const top = 46, height = 548, base = new Uint8ClampedArray(width * height * 4), mask = new Uint8ClampedArray(base.length), artworkMask = new Uint8ClampedArray(base.length)
    const center = (bodyLeft + bodyRight) / 2, radius = (bodyRight - bodyLeft) / 2
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const px = x + left, py = y + top, i = (y * width + x) * 4, j = (py * photo.info.width + px) * 4
      base.set(photo.data.subarray(j, j + 4), i)
      // The supplied PNG has near-transparent white extraction residue around the ceramic.
      mask[i + 3] = photo.data[j + 3] < 128 ? 0 : photo.data[j + 3]
      const t = (px - center) / radius, curve = Math.sqrt(Math.max(0, 1 - t * t))
      const artworkTop = 101 + 20 * curve, artworkBottom = 538 + 29 * curve
      const ceramicHandle = handle && px >= 810 && px <= 934
      if (Math.abs(t) < 1 && py >= artworkTop && py <= artworkBottom && !ceramicHandle && mask[i + 3]) artworkMask[i + 3] = 255
    }
    const geometry = { body: { centerX: (center - left) / width, radiusX: radius / width, top: {}, bottom: {} }, lightingSampleY: 0, wrapAngleRadians: Math.PI * 2 }
    // Looking toward the handle sees the two natural endpoints separated by white ceramic.
    // Periodic sampling is camera projection only: the input buffer is never rolled or edited.
    const data = mugSurface({ base, mask, artworkMask, wrap: ink.data, width, height, wrapWidth: ink.info.width, wrapHeight: ink.info.height, geometry, centerX: handle ? 1 : .5, repeatWrap: handle, photographicLighting: true })
    return sharp(Buffer.from(data), { raw: { width, height, channels: 4 } }).resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: true }).png().toBuffer()
  }
  return { front: await view(80, 508, 89, 580, false), back: await view(650, 440, 658, 1082, true) }
}
