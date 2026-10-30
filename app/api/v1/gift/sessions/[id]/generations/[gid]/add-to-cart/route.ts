// POST /api/v1/gift/sessions/{id}/generations/{gid}/add-to-cart { productId, lineId?, copies?, frameColor? } -> { generation, session, line, changed }.
// The single "Approve & Add to Cart" action: accepts that version and binds it to the product's cart line (its approved composition). Idempotent; never generates.
import { getUser } from '@/lib/store/auth'
import { giftDeps } from '@/lib/v1/gift/real'
import { addToCartH, signInRequired } from '@/lib/v1/gift/handlers'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function POST(req: Request, ctx: { params: Promise<{ id: string; gid: string }> }) {
  const user = await getUser().catch(() => null)
  const p = await ctx.params
  return user ? addToCartH(req, user, giftDeps(), p.id, p.gid) : signInRequired()
}
