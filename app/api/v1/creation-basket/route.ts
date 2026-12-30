// app/api/v1/creation-basket/route.ts
//
// POST — create a new mixed-cabinet creation basket for the authenticated user.
// Returns { basketId }.
//
// The basket is immediately usable for addBasketLine calls.
// No payment, no generation, no entitlement is created here.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { NextRequest, NextResponse } from 'next/server'
import { getUser }                   from '@/lib/store/auth'
import { createCreationBasket }      from '@/lib/store/creation-basket'

export async function POST(_req: NextRequest) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })

  try {
    const basket = await createCreationBasket(user.id)
    return NextResponse.json({ basketId: basket.id }, { status: 201 })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[api/v1/creation-basket POST] failed', msg)
    return NextResponse.json({ error: 'creation_basket_create_failed', message: msg }, { status: 500 })
  }
}
