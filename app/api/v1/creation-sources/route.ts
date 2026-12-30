// app/api/v1/creation-sources/route.ts
//
// POST — upload a source image for use in a creation basket line.
//
// Accepts a base64 source image, validates it (format, size), uploads it to
// the 'creation-sources' Supabase storage bucket, and returns a { storageRef }
// that the caller puts into addBasketLine's scopedSourceRefs[].storageRef.
//
// The storageRef is scoped to the authenticated user:
//   {ownerId}/{uuid}.{ext}
// No cross-owner access is possible through the service-role key because the
// storageRef is opaque to other users (they cannot construct or guess it).
//
// Validation:
//   • JPEG / PNG / WebP only.
//   • Max 20 MB base64 (≈15 MB raw).
//   • Long edge ≥ 512 px.
//
// Storage TTL: source images inherit the bucket's object lifecycle policy.
// Set a 7-day TTL on the creation-sources bucket in Supabase; the basket line's
// sourceExpiresAt field mirrors this so the checkout gate can reject stale sources.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { randomUUID }                from 'crypto'
import { getUser }                   from '@/lib/store/auth'
import { supabaseAdmin }             from '@/lib/supabase'
import { CREATION_SOURCES_BUCKET }   from '@/lib/store/creation-job-dispatch'

const MAX_B64_LENGTH = 20 * 1024 * 1024    // 20 MB base64 ≈ 15 MB raw
const MIN_LONG_EDGE  = 512                  // px

// 7-day TTL matches the recommended bucket lifecycle policy.
const SOURCE_TTL_MS = 7 * 24 * 60 * 60 * 1000

export async function POST(req: NextRequest) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })

  let body: any
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const rawB64 = typeof body.imageB64 === 'string' ? body.imageB64 : ''
  if (!rawB64) return NextResponse.json({ error: 'image_b64_required' }, { status: 400 })
  if (rawB64.length > MAX_B64_LENGTH) {
    return NextResponse.json({ error: 'image_too_large' }, { status: 413 })
  }

  // Validate image format and dimensions.
  let ext = 'png'
  try {
    const bytes = Buffer.from(rawB64, 'base64')
    const meta  = await sharp(bytes).metadata()
    const fmt   = meta.format
    if (!fmt || !['jpeg', 'png', 'webp'].includes(fmt)) {
      return NextResponse.json({ error: 'unsupported_format' }, { status: 400 })
    }
    ext = fmt === 'jpeg' ? 'jpg' : fmt
    const longEdge = Math.max(meta.width ?? 0, meta.height ?? 0)
    if (longEdge < MIN_LONG_EDGE) {
      return NextResponse.json({ error: `image_too_small: long_edge=${longEdge} min=${MIN_LONG_EDGE}` }, { status: 400 })
    }
  } catch {
    return NextResponse.json({ error: 'image_unreadable' }, { status: 400 })
  }

  // Upload to creation-sources bucket under owner scope.
  const id = randomUUID()
  const storageRef = `${user.id}/${id}.${ext}`
  const buffer     = Buffer.from(rawB64, 'base64')
  const { error: uploadErr } = await supabaseAdmin
    .storage
    .from(CREATION_SOURCES_BUCKET)
    .upload(storageRef, buffer, {
      contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}`,
      upsert:      false,
    })
  if (uploadErr) {
    console.error('[api/v1/creation-sources] upload failed:', uploadErr.message)
    return NextResponse.json({ error: 'upload_failed', message: uploadErr.message }, { status: 500 })
  }

  const expiresAt = new Date(Date.now() + SOURCE_TTL_MS).toISOString()
  return NextResponse.json({ storageRef, expiresAt }, { status: 201 })
}
