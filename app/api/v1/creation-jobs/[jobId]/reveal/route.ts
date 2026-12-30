// app/api/v1/creation-jobs/[jobId]/reveal/route.ts
//
// POST — record that the authenticated user has revealed a creation treasure.
//
// The treasure is looked up via the jobId. Reveal is idempotent: a second
// POST for the same jobId returns 200 with no side-effects.
//
// 404 if no treasure exists for this jobId (job may still be rendering).
// 409 if the treasure is not in an active access state.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse }  from 'next/server'
import { getUser }                    from '@/lib/store/auth'
import { supabaseAdmin }              from '@/lib/supabase'
import { recordTreasureReveal }       from '@/lib/store/creation-batch'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })

  const { jobId } = await params

  // Look up the treasure by jobId.
  const { data: treasure, error: readErr } = await supabaseAdmin
    .from('creation_treasures')
    .select('id, owner_id, access_state, revealed_at')
    .eq('job_id', jobId)
    .maybeSingle()
  if (readErr) {
    return NextResponse.json({ error: `reveal_read_failed: ${readErr.message}` }, { status: 500 })
  }
  if (!treasure) {
    return NextResponse.json({ error: 'creation_treasure_not_found' }, { status: 404 })
  }
  if (treasure.owner_id !== user.id) {
    // Don't leak that the treasure exists; return 404.
    return NextResponse.json({ error: 'creation_treasure_not_found' }, { status: 404 })
  }
  if (treasure.revealed_at) {
    // Already revealed — idempotent success.
    return NextResponse.json({ revealed: true, alreadyRevealed: true })
  }

  try {
    await recordTreasureReveal({ treasureId: treasure.id, ownerId: user.id })
    return NextResponse.json({ revealed: true })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[api/v1/creation-jobs/reveal POST] failed', msg)
    if (msg.startsWith('reveal_treasure_not_active')) {
      return NextResponse.json({ error: msg }, { status: 409 })
    }
    return NextResponse.json({ error: 'reveal_failed', message: msg }, { status: 500 })
  }
}
