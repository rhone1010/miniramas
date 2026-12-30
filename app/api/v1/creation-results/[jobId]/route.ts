// app/api/v1/creation-results/[jobId]/route.ts
//
// GET — serve a creation result image to its authenticated owner.
//
// Reads the creation_treasures row to verify ownership and access_state,
// then streams the image from the creation-results Supabase storage bucket.
// Never serves to unauthenticated callers or cross-owner reads.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse } from 'next/server'
import { getUser }                   from '@/lib/store/auth'
import { supabaseAdmin }             from '@/lib/supabase'
import { CREATION_RESULTS_BUCKET }   from '@/lib/store/creation-job-dispatch'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const user = await getUser()
  if (!user) return new NextResponse('Unauthorized', { status: 401 })

  const { jobId } = await params

  // Verify ownership and access state.
  const { data: treasure, error } = await supabaseAdmin
    .from('creation_treasures')
    .select('owner_id, asset_ref, access_state')
    .eq('job_id', jobId)
    .maybeSingle()
  if (error || !treasure) return new NextResponse('Not found', { status: 404 })
  if (treasure.owner_id !== user.id) return new NextResponse('Not found', { status: 404 })
  if (treasure.access_state !== 'active') return new NextResponse('Not available', { status: 403 })

  // Stream from storage.
  const { data, error: dlErr } = await supabaseAdmin
    .storage
    .from(CREATION_RESULTS_BUCKET)
    .download(treasure.asset_ref)
  if (dlErr || !data) return new NextResponse('Asset not found', { status: 404 })

  const buffer = Buffer.from(await data.arrayBuffer())
  return new NextResponse(buffer, {
    headers: {
      'Content-Type':  'image/png',
      'Cache-Control': 'private, max-age=86400',
      'Content-Disposition': `attachment; filename="creation-${jobId}.png"`,
    },
  })
}
