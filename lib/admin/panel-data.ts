// lib/admin/panel-data.ts
//
// Every number the control panel shows comes through here. The arithmetic
// lives in Postgres (migration 017) so "revenue" means one thing in one
// place; this file only fetches and types it.

import { supabaseAdmin } from '@/lib/supabase'
import type {
  Overview, Engine, Marketing, Customers, Fulfilment, Health, Controls,
  Activity, AiOps, AttentionEvidence, SectionState, AckRow,
} from './panel-types'

export type * from './panel-types'

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const { data, error } = await supabaseAdmin.rpc(fn, args)
  if (error) {
    console.error(`[panel] ${fn} failed:`, error.message)
    return null
  }
  return data as T
}

/**
 * Like rpc(), but says WHY there is no data. A function that does not exist yet (migration 064 not applied)
 * is an expected state, reported as 'not_installed'; anything else is an 'error'. Either way the caller gets
 * null data and the rest of the panel is unaffected.
 */
export async function rpcState<T>(fn: string, args: Record<string, unknown> = {}): Promise<{ data: T | null; state: SectionState }> {
  const { data, error } = await supabaseAdmin.rpc(fn, args)
  if (!error) return { data: (data as T) ?? null, state: 'ok' }
  const missing = error.code === 'PGRST202' || error.code === '42883' || /could not find the function|does not exist/i.test(error.message ?? '')
  if (missing) console.warn(`[panel] ${fn} is not installed yet (migration 064)`)
  else console.error(`[panel] ${fn} failed:`, error.message)
  return { data: null, state: missing ? 'not_installed' : 'error' }
}

export const getActivity = (days = 7) => rpcState<Activity>('panel_activity', { days })
export const getAiOps    = (days = 7) => rpcState<AiOps>('panel_ai_ops',    { days })
/** Migration 068. Read-only evidence of unresolved customer-impacting failures; deliberately has no date range. */
export const getAttention = () => rpcState<AttentionEvidence>('panel_attention')

/** Migration 070. Every workflow change (the current mark has no revoked_at; the rest are the history). A missing table is an expected state ('not_installed'), not an error. */
export async function getAcks(): Promise<{ data: AckRow[] | null; state: SectionState }> {
  try {
    const { data, error } = await supabaseAdmin.from('admin_incident_acks')
      .select('id, incident_key, reason, note, status_at_ack, created_at, revoked_at').order('created_at', { ascending: false }).limit(1000)
    if (!error) return { data: (data ?? []) as AckRow[], state: 'ok' }
    const missing = error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message ?? '')
    if (!missing) console.error('[panel] acknowledgements failed:', error.message)
    return { data: null, state: missing ? 'not_installed' : 'error' }
  } catch (err) {
    // Acknowledgements are a convenience: whatever goes wrong here must never take the rest of the panel down.
    console.error('[panel] acknowledgements threw:', err instanceof Error ? err.message : err)
    return { data: null, state: 'error' }
  }
}

export const getOverview   = (days = 7)  => rpc<Overview>('panel_overview',   { days })
export const getEngine     = (days = 30) => rpc<Engine>('panel_engine',       { days })
export const getMarketing  = (days = 7)  => rpc<Marketing>('panel_marketing', { days })
export const getCustomers  = ()          => rpc<Customers>('panel_customers')
/**
 * The Fulfilment totals come from panel_fulfilment (unchanged). Its `recent` list is only the latest 40, which is too few to
 * group by month, week and day, so the list is read wider here: the same print_orders columns, read-only, newest first.
 * If that read fails the original 40 are used and the page says so.
 */
export const FULFILMENT_LIST_LIMIT = 500
export async function getFulfilment(): Promise<Fulfilment | null> {
  const base = await rpc<Fulfilment>('panel_fulfilment')
  if (!base) return base
  try {
    const { data, error } = await supabaseAdmin.from('print_orders')
      .select('id, status, created_at, paid_at, placed_at, shipped_at, customer_email, owner_key, retail_total_cents, prodigi_order_id, tracking_url, error_message')
      .order('created_at', { ascending: false }).limit(FULFILMENT_LIST_LIMIT)
    if (error || !data) { if (error) console.error('[panel] wide order list failed, using the latest 40:', error.message); return base }
    return { ...base, recent: data.map(o => ({ ...(o as object), status: String((o as { status: unknown }).status), items: null })) as Fulfilment['recent'], listLimit: FULFILMENT_LIST_LIMIT }
  } catch (err) {
    console.error('[panel] wide order list threw, using the latest 40:', err instanceof Error ? err.message : err)
    return base
  }
}
export const getHealth     = (days = 7)  => rpc<Health>('panel_health',       { days })
export const getControls   = ()          => rpc<Controls>('panel_controls')

export async function getAll(days = 7) {
  const [overview, engine, marketing, customers, fulfilment, health, controls, activity, aiOps, attention, acks] =
    await Promise.all([
      getOverview(days), getEngine(30), getMarketing(days),
      getCustomers(), getFulfilment(), getHealth(days), getControls(),
      getActivity(days), getAiOps(days), getAttention(), getAcks(),
    ])
  return {
    overview, engine, marketing, customers, fulfilment, health, controls,
    activity: activity.data, aiOps: aiOps.data, attention: attention.data, acks: acks.data,
    sections: { activity: activity.state, aiOps: aiOps.state, attention: attention.state, acks: acks.state },
  }
}


// Display helpers live in lib/admin/format.ts — kept separate so the client
// component can import them without dragging Supabase into the browser
// bundle. Re-exported here for server-side callers.
export { money, num, pct, secs, delta } from './format'
