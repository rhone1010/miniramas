// Account uses the existing reusable Unlock balance and purchase records.
import { PREVIEW_BUCKET } from '@/lib/store/preview'
import { byId } from '@/lib/v1/portraits/effect-registry'
import { GROUPS_EFFECTS } from '@/lib/v1/groups/groups-effects'
import { PETS_35 } from '@/lib/v1/pets/pets-catalog-35'
import { NextResponse } from 'next/server'
import { getUser } from '@/lib/store/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { collectionUnlockBalance, COLLECTION_UNLOCK_LOCK, COLLECTION_UNLOCK_OFFERS } from '@/lib/store/collection-unlocks'

export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ user: null }, { status: 401 })
  async function soft<T>(read: () => Promise<T>): Promise<T | null> {
    try { return await read() } catch { return null }
  }
  const [balance, ledger, purchases, packs, giftOrders, printOrders] = await Promise.all([
    soft(() => collectionUnlockBalance(user.id)),
    soft(async () => {
      const rows: { consumed_at: string; locked_variant: string | null }[] = []
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabaseAdmin.from('entitlements')
          .select('consumed_at,locked_variant,purchases!inner(status)')
          .eq('user_id', user.id).eq('locked_style', COLLECTION_UNLOCK_LOCK)
          .eq('status', 'consumed').eq('purchases.status', 'paid')
          .order('consumed_at', { ascending: false }).order('id', { ascending: false })
          .range(offset, offset + 499)
        if (error) throw error
        rows.push(...(data ?? []))
        if (!data || data.length < 500) break
      }
      const ids = rows.map(r => r.locked_variant).filter((id): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id))
      // Only enrich IDs bound to this account's consumed, paid unlocks.
      // Missing artwork must not hide the financial activity itself.
      const { data: artwork } = ids.length ? await supabaseAdmin.from('preview_ledger')
        .select('id,preset,series,storage_path,unlocked_at').in('id', ids) : { data: [] }
      const images = new Map((artwork ?? []).map(a => [a.id, a]))
      return Promise.all(rows.map(async r => {
        const a = r.locked_variant ? images.get(r.locked_variant) : undefined
        let thumbnail: string | null = null
        if (a?.unlocked_at && a.storage_path) {
          try {
            const { data: signed } = await supabaseAdmin.storage.from(PREVIEW_BUCKET).createSignedUrl(a.storage_path, 3600)
            thumbnail = signed?.signedUrl ?? null
          } catch { /* Keep the activity if its thumbnail is unavailable. */ }
        }
        const effect = a?.series === 'groups' ? GROUPS_EFFECTS[a.preset ?? '']
          : a?.series === 'pets' ? PETS_35[a.preset ?? ''] : byId(a?.preset ?? '')
        return { delta: -1, reason: 'unlock', created_at: r.consumed_at,
          artworkId: a?.id ?? null, effectName: effect?.label ?? null, thumbnail }
      }))
    }),
    soft(async () => {
      const { data, error } = await supabaseAdmin.from('purchases')
        .select('sku_id,amount_cents,status,created_at')
        .eq('user_id', user.id).order('created_at', { ascending: false }).limit(20)
      if (error) throw error
      return (data ?? []).map(r => {
        const offer = COLLECTION_UNLOCK_OFFERS.find(o => o.sku === r.sku_id)
        const label = offer ? `${offer.count} Collection Unlock${offer.count === 1 ? '' : 's'}`
          : r.sku_id === 'unlock_addon_1' ? 'Collection artwork unlock purchase'
          : r.sku_id === 'single' || String(r.sku_id || '').startsWith('basket_discover_') ? 'Crafted Collection'
          : 'Purchase'
        return { ...r, label }
      })
    }),
    soft(async () => {
      const { data, error } = await supabaseAdmin.from('gift_preview_packs')
        .select('id,amount_cents,status,paid_at').eq('user_id', user.id)
        .order('paid_at', { ascending: false }).limit(20)
      if (error) throw error
      return (data ?? []).map(r => ({ id: r.id, amount_cents: r.amount_cents, created_at: r.paid_at,
        status: 'paid', purchase_status: r.status, label: r.status === 'refunded' ? 'Six More · refunded' : 'Six More' }))
    }),
    soft(async () => {
      const { data: sessions, error: sessionError } = await supabaseAdmin.from('gift_sessions')
        .select('order_id').eq('user_id', user.id).not('order_id', 'is', null)
      if (sessionError) throw sessionError
      const ids = [...new Set((sessions ?? []).map(r => r.order_id))]
      if (!ids.length) return []
      const { data, error } = await supabaseAdmin.from('print_orders')
        .select('id,retail_total_cents,status,paid_at').eq('owner_key', user.id).in('id', ids)
        .not('paid_at', 'is', null).order('paid_at', { ascending: false }).limit(20)
      if (error) throw error
      return (data ?? []).map(r => ({ id: r.id, amount_cents: r.retail_total_cents, created_at: r.paid_at,
        status: 'paid', purchase_status: r.status, label: 'Your gifts · ' + r.status.replace(/_/g, ' ') }))
    }),
    soft(async () => {
      const { data, error } = await supabaseAdmin.from('print_orders')
        .select('id,stripe_session_id,prodigi_merchant_ref,status,paid_at,shipped_at,retail_total_cents,tracking_number,tracking_url,shipping_carrier')
        .eq('owner_key', user.id).not('paid_at', 'is', null)
        .order('paid_at', { ascending: false }).limit(20)
      if (error) throw error
      return (data ?? []).map(r => ({
        id:             r.id,
        sessionId:      r.stripe_session_id,
        ref:            r.prodigi_merchant_ref ?? null,
        status:         r.status,
        paidAt:         r.paid_at,
        shippedAt:      r.shipped_at ?? null,
        totalCents:     r.retail_total_cents,
        trackingNumber: r.tracking_number ?? null,
        trackingUrl:    r.tracking_url ?? null,
        shippingCarrier: r.shipping_carrier ?? null,
      }))
    }),
  ])
  const purchaseHistory = purchases === null && packs === null && giftOrders === null ? null
    : [...(purchases ?? []), ...(packs ?? []), ...(giftOrders ?? [])]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 60)
  return NextResponse.json({
    user: { id: user.id, email: user.email ?? null, since: (user as any).created_at ?? null },
    unlocks: balance === null ? null : { reusable: balance }, ledger, purchases: purchaseHistory,
    printOrders,
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}

// ── DELETE ───────────────────────────────────────────────────
//
// Unchanged in behaviour. Two notes, both worth acting on before this is put
// in front of a customer:
//
//   1 · The forfeited count reads `entitlements`, which is the superseded
//       preview-then-unlock model. Under credits the number that matters is
//       credit_balances.balance, and this will report 0 while a customer
//       destroys a real balance.
//
//   2 · There is no confirmation here and no undo anywhere. A DELETE that
//       reaches this route has already happened. Whatever calls it needs to
//       be certain — the glass does not call it today.
export async function DELETE() {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  // What is actually being forfeited, under the model that governs.
  const { data: bal } = await supabaseAdmin
    .from('credit_balances')
    .select('balance')
    .eq('owner_key', user.id)
    .maybeSingle()

  const forfeitedCredits = bal?.balance ?? 0
  if (forfeitedCredits > 0) {
    console.warn(
      '[account/delete] forfeited_credits',
      `userId=${user.id}`,
      `credits=${forfeitedCredits}`,
    )
  }

  const { error } = await supabaseAdmin.auth.admin.deleteUser(user.id)
  if (error) {
    console.error('[account/delete] auth.admin.deleteUser failed', error.message)
    return NextResponse.json({ error: 'delete_failed', message: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, forfeited: forfeitedCredits })
}
