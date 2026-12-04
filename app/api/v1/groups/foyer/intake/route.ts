// app/api/v1/groups/foyer/intake/route.ts
//
// POST { source_images_b64: [b64] }  -- Groups' guest photo intake. Anonymous,
// so a visitor can explore before signing in; sign-in is asked for at purchase.
//
// The safeguards are the ones already in force:
//   - one photograph, checked to be a JPEG, PNG or WebP inside the wire limit
//     before any paid call sees it;
//   - the same per-IP ration as the Portraits and Pets intakes (foyer-policy),
//     claimed before the vision call, closed when it cannot be checked;
//   - the same examination as the signed-in /groups/analyze, age rule included.
//     An examination that fails answers 'unavailable': nothing is accepted.
// /groups/generate still requires an account and applies the age rule again.
//
// Answers:
//   200 the signed-in analyze answer (including nothing_to_craft)
//   403 { ok:false, code:'age_restricted' }
//   429 / 503 { ok:false, status:'unavailable' }
//   400 { ok:false, status:'bad_request', error }

import { NextRequest, NextResponse } from 'next/server'
import { examineGroupPhotos } from '@/lib/v1/groups/groups-analysis'
import { decodeSource, foyerDb } from '@/lib/v1/foyer/foyer-source'
import { foyerSecret, ipIdentity, deviceMarker } from '@/lib/v1/foyer/foyer-identity'
import { claimIntake } from '@/lib/v1/foyer/foyer-allowance'
import { previewIntakeCapBypass } from '@/lib/v1/foyer/foyer-preview-bypass'   // TEMPORARY PREVIEW TEST BYPASS, as in the Portraits and Pets intakes

export const runtime     = 'nodejs'
export const maxDuration = 60

const NO_STORE = { 'Cache-Control': 'no-store' }
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })
const unavailable = (status = 503) => reply({ ok: false, status: 'unavailable' }, status)
const badRequest = (error: string) => reply({ ok: false, status: 'bad_request', error }, 400)

export async function POST(req: NextRequest) {
  const t0 = Date.now()
  let body: any
  try { body = await req.json() } catch { return badRequest('invalid_json') }

  /* One photograph per claim: the ration counts what is actually paid for. */
  const sources = body?.source_images_b64
  if (!Array.isArray(sources) || sources.length !== 1) return badRequest('one_photograph_required')
  const src = await decodeSource(sources[0])
  if ('error' in src) return badRequest(src.error)

  const secret = foyerSecret()
  const sb     = foyerDb()
  if (!secret || !sb) {
    console.error(`[groups/foyer/intake] unavailable: ${!secret ? 'FOYER_HMAC_SECRET missing or short' : 'supabase not configured'}`)
    return unavailable()
  }
  if (!previewIntakeCapBypass()) {   // TEMPORARY PREVIEW TEST BYPASS: on a Vercel preview, no claim and no row, exactly as Portraits and Pets
    const cap = await claimIntake(sb, ipIdentity(req, secret), deviceMarker(req))
    if (cap !== 'ok') return unavailable(cap === 'capped' ? 429 : 503)
  }

  const openaiApiKey = process.env.OPENAI_API_KEY
  if (!openaiApiKey) return unavailable()
  try {
    const answer = await examineGroupPhotos([src.b64], openaiApiKey, t0, 'groups/foyer/intake')
    answer.headers.set('Cache-Control', 'no-store')
    return answer
  } catch (e) {
    console.error('[groups/foyer/intake] analysis failed', e)
    return unavailable()
  }
}
