// app/api/v1/creation-basket/[basketId]/lines/route.ts
//
// POST — add a configured creation line to an open basket.
// DELETE — remove a line from an open basket (lineId in request body).
//
// POST body:
//   {
//     addIntentIdempotencyKey: string   // client UUID; prevents double-add
//     cabinetId:               string
//     effectId:                string
//     variantId?:              string | null
//     digitalSkuId:            string
//     configurationSnapshot?:  Record<string, unknown>
//     scopedSourceRefs?:       ScopedSourceRef[]
//     sourceValidationState?:  'pending' | 'valid' | 'expired' | 'rejected'
//     sourceExpiresAt?:        string | null
//   }
//
// DELETE body:
//   { lineId: string }
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse }  from 'next/server'
import { getUser }                    from '@/lib/store/auth'
import { addBasketLine, removeBasketLine } from '@/lib/store/creation-basket'

const ADD_BAD_REQUEST = [
  'creation_basket_not_found',
  'creation_basket_not_open',
  'creation_basket_sku_not_found',
  'creation_basket_sku_inactive',
  'creation_basket_sku_kind_ineligible',
  'creation_basket_line_limit_exceeded',
]

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ basketId: string }> },
) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })

  const { basketId } = await params

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const key = typeof body.addIntentIdempotencyKey === 'string' ? body.addIntentIdempotencyKey : ''
  if (!key) return NextResponse.json({ error: 'add_intent_idempotency_key_required' }, { status: 400 })

  const cabinetId   = typeof body.cabinetId   === 'string' ? body.cabinetId   : ''
  const effectId    = typeof body.effectId    === 'string' ? body.effectId    : ''
  const digitalSkuId = typeof body.digitalSkuId === 'string' ? body.digitalSkuId : ''
  if (!cabinetId)    return NextResponse.json({ error: 'cabinet_id_required' }, { status: 400 })
  if (!effectId)     return NextResponse.json({ error: 'effect_id_required' }, { status: 400 })
  if (!digitalSkuId) return NextResponse.json({ error: 'digital_sku_id_required' }, { status: 400 })

  try {
    const line = await addBasketLine({
      basketId,
      ownerId:                 user.id,
      addIntentIdempotencyKey: key,
      cabinetId,
      effectId,
      variantId:               typeof body.variantId === 'string' ? body.variantId : null,
      digitalSkuId,
      configurationSnapshot:   body.configurationSnapshot && typeof body.configurationSnapshot === 'object'
                                 ? body.configurationSnapshot
                                 : {},
      scopedSourceRefs:        Array.isArray(body.scopedSourceRefs) ? body.scopedSourceRefs : [],
      sourceValidationState:   typeof body.sourceValidationState === 'string'
                                 ? body.sourceValidationState
                                 : 'pending',
      sourceExpiresAt:         typeof body.sourceExpiresAt === 'string' ? body.sourceExpiresAt : null,
    })
    return NextResponse.json({ line }, { status: 201 })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[api/v1/creation-basket/lines POST] failed', msg)
    if (ADD_BAD_REQUEST.some((p) => msg.startsWith(p))) {
      return NextResponse.json({ error: msg }, { status: 400 })
    }
    return NextResponse.json({ error: 'creation_basket_line_add_failed', message: msg }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ basketId: string }> },
) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })

  const { basketId } = await params

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const lineId = typeof body.lineId === 'string' ? body.lineId : ''
  if (!lineId) return NextResponse.json({ error: 'line_id_required' }, { status: 400 })

  try {
    await removeBasketLine({ lineId, basketId, ownerId: user.id })
    return NextResponse.json({ removed: true })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[api/v1/creation-basket/lines DELETE] failed', msg)
    if (msg.startsWith('creation_basket_not_found')) {
      return NextResponse.json({ error: msg }, { status: 404 })
    }
    if (msg.startsWith('creation_basket_not_open')) {
      return NextResponse.json({ error: msg }, { status: 400 })
    }
    return NextResponse.json({ error: 'creation_basket_line_remove_failed', message: msg }, { status: 500 })
  }
}
