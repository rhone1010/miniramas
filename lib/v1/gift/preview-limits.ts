// lib/v1/gift/preview-limits.ts
//
// THE RESOLUTION LIMIT OF EVERYTHING A CUSTOMER IS SHOWN BEFORE PAYING. Every watermarked preview, comparison picture, composition preview and product mockup is reduced to at most PREVIEW_MAX_PX on
// its long edge BEFORE it is watermarked, so the stored customer file is never a large clean-resolution picture with a mark on it. The clean master is stored separately, privately, and is never
// signed or named in a customer view. A purchased line's own mockup and the owner's Collection downloads are not previews and are not reduced.
import sharp from 'sharp'

/** About 1000 to 1200 px: the long edge of a product mockup or large view. */
export const PREVIEW_MAX_PX = 1200

/** The picture reduced to PREVIEW_MAX_PX (never enlarged, shape unchanged), as PNG, with its size. A picture already within the limit is re-encoded, not resampled. */
export async function limitedForPreview(image: Buffer): Promise<{ png: Buffer; width: number; height: number }> {
  const png = await sharp(image).resize({ width: PREVIEW_MAX_PX, height: PREVIEW_MAX_PX, fit: 'inside', withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true })
  return { png: png.data, width: png.info.width, height: png.info.height }
}
