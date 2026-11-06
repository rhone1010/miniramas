// lib/admin/panel-types.ts
//
// Shapes only. No imports, no runtime code — this is what the client
// component reads so there is no path at all from the browser bundle to
// the Supabase client.

export type Overview = {
  days: number
  revenue_cents: number
  revenue_prior_cents: number
  crafts: number
  crafts_prior: number
  prints: number
  prints_prior: number
  customers: number
  customers_prior: number
  credits_held: number
  orders_in_error: number
  orders_in_error_oldest: string | null
  funnel: {
    visited: number; series: number; uploaded: number
    chose: number; checkout: number; paid: number
  }
}

export type Engine = {
  days: number
  renders_all_time: number
  renders_recent: number
  first_pass_pct: number | null
  kept_pieces: number
  cost_total_cents: number
  cost_per_render: number | null
  cost_per_passed: number | null
  attributed: number
  outcomes: { passed: number; failed: number; rejected: number; redirected: number }
  by_finish: Array<{
    finish: string; crafted: number; first_pct: number | null
    avg_attempts: number | null; likeness: number | null; cost_each: number | null
  }>
}

export type Marketing = {
  days: number
  headline: {
    visits: number; people: number; series_views: number
    printshop: number; print_checkout: number
  }
  sources:   Array<{ source: string; visits: number; paid: number }>
  campaigns: Array<{ content: string; campaign: string; visits: number; paid: number }>
  rooms:     Array<{ room: string; n: number }>
  pages:     Array<{ target: string; n: number }>
}

export type Customers = {
  total: number
  crafted_only: number
  repeat: number
  credits_held: number
  people: Array<{
    owner_key: string; email: string | null; first_seen: string
    credits: number; pieces: number; prints: number
    spent_cents: number; purchases: number
  }>
}

export type Fulfilment = {
  orders: number
  in_error: number
  retail_cents: number
  wholesale_cents: number
  margin_pct: number | null
  recent: Array<{
    id: string; status: string; created_at: string
    customer_email: string; owner_key: string | null
    retail_total_cents: number; prodigi_order_id: string | null
    tracking_url: string | null; error_message: string | null
    items: unknown
    /** Present when the list was read directly (see getFulfilment); absent in the original 40-row RPC answer. */
    paid_at?: string | null; placed_at?: string | null; shipped_at?: string | null
  }>
  /** Set when `recent` was read wider than the RPC's 40. */
  listLimit?: number
}

export type Health = {
  days: number
  median_ms: number | null
  p95_ms: number | null
  failure_pct: number | null
  open_incidents: number
  hourly: Array<{ hour: number; avg_s: number; n: number; fails: number }>
  incidents: Array<{
    incident_id: string; severity: string; surface: string; component: string
    summary: string; count: number; first_seen: string; last_seen: string; status: string
  }>
}

export type Controls = {
  qa_settings: Array<{
    series: string; source_strictness: number; render_strictness: number
    qa_enabled: boolean; updated_at: string
  }>
  flags:   Array<{ owner_key: string; fulfilment: boolean; note: string | null; updated_at: string }>
  prompts: Array<{ engine_id: string; created_at: string; score: number | null; iterations: number | null }>
}

// ── Phase 2: operational intelligence (migration 064; aggregates only, no identifiers) ──

/** Live activity from public.events. "Page views" count loads; "visitors" count each anon_id once. */
export type Activity = {
  days: number
  headline: {
    visitors: number; sessions: number; page_views: number
    registrants: number; signed_in_users: number; returning_visitors: number
    active_now: number; last_24h: number
    /** Paid commerce: kept apart from beta activity. */
    reached_checkout: number; purchasers: number
  }
  daily:     Array<{ day: string; visitors: number; sessions: number; page_views: number; registrants: number }>
  devices:   Array<{ device: string; visitors: number; sessions: number }>
  pages:     Array<{ path: string; page_views: number; visitors: number }>
  countries: Array<{ country: string; visitors: number }>
  pages_tracked: number
}

type Timing = { timed: number; p50_ms: number | null; p95_ms: number | null }

/** AI operations. Everything is a recorded count or timing EXCEPT portraits_qa[].est_cost_cents (an estimate; see lib/admin/ai-rates.ts). */
export type AiOps = {
  days: number
  portraits_qa: Array<{
    series: string; requests: number; passed: number; failed: number; errored: number
    rejected: number; redirected: number; stuck: number; first_pass: number; attempts: number
    p50_ms: number | null; p95_ms: number | null; est_cost_cents: number
  }>
  /** One craft_started row per effect requested, every Series. */
  crafts:    Array<{ series: string; requested: number; people: number; credits_spent: number }>
  /** Pieces saved to collections (the only success record for Pets and Groups). */
  delivered: Array<{ series: string; pieces: number }>
  gift: {
    generations: {
      requests: number; ready: number; failed: number; in_flight: number
      free_kind: number; paid_kind: number; correction_kind: number; attempts: number
    } & Timing
    previews: { requests: number; ready: number; failed: number; in_flight: number; attempts: number } & Timing
  }
  errors: Array<{ area: string; incidents: number; occurrences: number }>
}

/** 'not_installed' = migration 064 has not been applied yet. The section says so; nothing else changes. */
export type SectionState = 'ok' | 'not_installed' | 'error'

// ── Needs attention (migration 068; read-only EVIDENCE, severity is decided in lib/admin/attention.ts) ──

export type AttentionBlock = 'orders' | 'purchases' | 'gift' | 'assets' | 'tracking'

export type AttentionEvidence = {
  generated_at: string
  /** 'unavailable' = this database cannot read that source yet. Its rows are empty and the Admin must say "not checked", never "clear". */
  blocks: Record<AttentionBlock, 'ok' | 'unavailable'>
  orders: Array<{
    id: string; status: string; created_at: string; paid_at: string | null; placed_at: string | null
    shipped_at: string | null; updated_at: string | null; customer_email: string | null; owner_key: string | null
    retail_total_cents: number | null
    /** Booleans only: no payment or provider identifier ever leaves the database. */
    has_provider_ref: boolean; has_payment_ref: boolean; error_message: string | null
  }>
  purchases: Array<{
    id: string; paid_at: string; amount_cents: number; sku_id: string; sku_kind: string | null
    has_charge: boolean; email: string | null; user_id: string | null
    gap: 'credits_not_granted' | 'no_entitlement'
  }>
  gift: Array<{
    generation_id: string; session_id: string; product_id: string; effect_id: string
    kind: 'paid' | 'correction'; status: 'failed' | 'pending' | 'generating'
    created_at: string; updated_at: string; error: string | null
    pack_status: string | null; pack_paid_at: string | null; session_has_order: boolean; email: string | null
  }>
  assets: Array<{
    order_id: string; item_index: number; status: string; error: string | null; updated_at: string
    attempts: number | null; customer_email: string | null; has_payment_ref: boolean
  }>
  /** Event name -> when it was first ever recorded. A funnel step that is missing here has never been tracked. */
  tracked: Record<string, string>
}

// ── Incident workflow (migration 070; 'urgent' and 'archived' need 071) ──
// Workflow status is SEPARATE from severity. It never changes an order, payment or fulfilment record.
export type AckReason = 'urgent' | 'known' | 'test' | 'resolved' | 'archived'
export const ACK_REASONS: Record<AckReason, string> = {
  urgent: 'Urgent', known: 'Known issue, being handled', test: 'Testing / sample data', resolved: 'Resolved', archived: 'Archived',
}
/** Where each status puts the incident: urgent stays in the active queue; archived goes to history; the rest are acknowledged. */
export const ACK_BUCKET: Record<AckReason, 'active' | 'acknowledged' | 'archived'> = {
  urgent: 'active', known: 'acknowledged', test: 'acknowledged', resolved: 'acknowledged', archived: 'archived',
}
export type AckRow = {
  id: string; incident_key: string; reason: AckReason; note: string | null; status_at_ack: string; created_at: string
  /** Set when the row was replaced or restored. Revoked rows are the history; the row without it is the current one. */
  revoked_at?: string | null
}

/** Everything the panel renders, in one object. */
export type PanelData = {
  overview:   Overview   | null
  engine:     Engine     | null
  marketing:  Marketing  | null
  customers:  Customers  | null
  fulfilment: Fulfilment | null
  health:     Health     | null
  controls:   Controls   | null
  /** Phase 2. Optional so the original seven fields stay the contract for everything that predates it. */
  activity?:  Activity   | null
  aiOps?:     AiOps      | null
  sections?:  { activity: SectionState; aiOps: SectionState; attention?: SectionState; acks?: SectionState }
  /** Migration 068. Null when it is not installed: the Overview then shows the limited view and says so. */
  attention?: AttentionEvidence | null
  /** Migration 070. Null when it is not installed: acknowledging is then unavailable and every incident stays in Needs attention. */
  acks?: AckRow[] | null
}
