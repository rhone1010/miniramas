// app/api/v1/creation-basket/[basketId]/route.ts
//
// GET — returns the basket with current lines and a fresh (or cached) quote.
//
// Response shape:
//   { basket: CreationBasket }
//
// 404 if the basket does not exist or is not owned by the authenticated user.

import { NextRequest, NextResponse }   from 'next/server'
import { getUser }                     from '@/lib/store/auth'
import { getBasketWithQuote }          from '@/lib/store/creation-basket'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ basketId: string }> },
) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 })

  const { basketId } = await params

  try {
    const basket = await getBasketWithQuote({ basketId, ownerId: user.id })
    return NextResponse.json({ basket })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (msg.startsWith('creation_basket_not_found')) {
      return NextResponse.json({ error: msg }, { status: 404 })
    }
    console.error('[api/v1/creation-basket GET] failed', msg)
    return NextResponse.json({ error: 'creation_basket_read_failed', message: msg }, { status: 500 })
  }
}
