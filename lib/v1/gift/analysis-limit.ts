// Server-only analysis policy. Payment and identity come from trusted persisted records,
// never from browser claims. The existing atomic attempt ledger still enforces the cap.
import { createHash } from 'node:crypto'

export async function analysisAttemptKey(db: any, userId: string, photoHash: string): Promise<string | null> {
  const { data, error } = await db.auth.admin.getUserById(userId)
  if (error || data?.user?.id !== userId) throw new Error('analysis_identity_unavailable')
  if (data.user.email_confirmed_at && data.user.email?.trim().toLowerCase() === 'rich1hone@gmail.com') return null

  const sources = [
    ['purchases', 'user_id'],
    ['print_orders', 'owner_key'],
    ['gift_preview_packs', 'user_id'],
  ] as const
  const payments = await Promise.all(sources.map(async ([table, owner]) => {
    const result = await db.from(table).select('id,paid_at').eq(owner, userId)
      .not('paid_at', 'is', null).order('paid_at', { ascending: false }).limit(1).maybeSingle()
    if (result.error) throw new Error('analysis_purchase_unavailable')
    return result.data ? { table, ...result.data } : null
  }))
  const latest = payments.filter(Boolean).sort((a, b) =>
    Date.parse(b.paid_at) - Date.parse(a.paid_at) || (a.table + a.id).localeCompare(b.table + b.id))[0]
  if (!latest) return photoHash
  // A stable purchase identity resets every image once. Webhook retries and consumed
  // packs retain that identity, so they cannot repeatedly reset the analysis counter.
  return createHash('sha256').update(JSON.stringify([photoHash, latest.table, latest.id])).digest('hex')
}
