// The calls the Supabase store makes for the 060 allowance functions, against a recording stand-in for the database client (no database). They pin the compatibility contract of migration 060:
//   * the NEW build speaks only the new function names with preview-unit caps (p_*_previews), never the batch-shaped old names;
//   * a database that has not run 060 refuses the new build's reservation (it fails closed) and the build does NOT fall back to the old batch-shaped function;
//   * the read of the allowance falls back to the old status function with BATCH caps (2, 2, 6, 20), expressed in previews, so a session still loads before 060.
import { it, expect } from 'vitest'
import { supabaseGiftStore } from './store'

const missing = (fn: string) => ({ message: `Could not find the function public.${fn}(p_effects, p_key, p_session, p_user) in the schema cache`, code: 'PGRST202' })
function fakeDb(handlers: Record<string, (args: any) => { data?: any; error?: any }>) {
  const calls: Array<{ fn: string; args: any }> = []
  return {
    calls,
    rpc: async (fn: string, args: any) => { calls.push({ fn, args }); const h = handlers[fn]; return h ? h(args) : { data: null, error: missing(fn) } },
    from: () => ({ select: () => ({ eq: () => ({ eq: async () => ({ count: 1, error: null }) }) }) }),
  }
}

it('reservation uses gift_reserve_previews with preview-unit caps and none of the batch-shaped names', async () => {
  const db = fakeDb({ gift_reserve_previews: () => ({ data: [{ o_batch_id: 'b1', o_reused: false }], error: null }) })
  const store = supabaseGiftStore({ ...db, from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { id: 'b1' }, error: null }) }) }) }) })
  await store.reserveBatch({ sessionId: 's', userId: 'u', key: 'key-0000001', effects: ['a', 'b', 'c'] } as any)
  expect(db.calls.map(c => c.fn)).toEqual(['gift_reserve_previews'])
  expect(Object.keys(db.calls[0].args).sort()).toEqual(['p_24h_previews', 'p_effects', 'p_key', 'p_photo_previews', 'p_session', 'p_session_previews', 'p_total_previews', 'p_user'])
  expect(db.calls[0].args).toMatchObject({ p_effects: ['a', 'b', 'c'], p_session_previews: 12, p_photo_previews: 12, p_24h_previews: 36, p_total_previews: 120 })
})

it('a database without 060 refuses the reservation and nothing falls back to the batch-shaped function', async () => {
  const db = fakeDb({})                                                                          // no gift_reserve_previews: "Could not find the function ... in the schema cache"
  const store = supabaseGiftStore(db)
  await expect(store.reserveBatch({ sessionId: 's', userId: 'u', key: 'key-0000001', effects: ['a', 'b', 'c'] } as any)).rejects.toThrow(/could not find the function/i)
  expect(db.calls.map(c => c.fn)).toEqual(['gift_reserve_previews'])                             // exactly one attempt, no gift_reserve_batch
})

it('the allowance read falls back to the old status function with batch caps and speaks previews', async () => {
  const db = fakeDb({ gift_free_status: () => ({ data: [{ o_available: true, o_used_in_session: 1, o_reason: null }], error: null }) })      // gift_allowance is missing
  const store = supabaseGiftStore(db)
  const a = await store.allowance('s', 'u')
  expect(db.calls.map(c => c.fn)).toEqual(['gift_allowance', 'gift_free_status'])
  expect(db.calls[1].args).toMatchObject({ p_session_cap: 2, p_photo_cap: 2, p_24h_cap: 6, p_total_cap: 20 })
  expect(a.free).toMatchObject({ total: 12, used: 6, remaining: 6, blockedReason: null }); expect(a.paid.packs).toBe(1)
})
