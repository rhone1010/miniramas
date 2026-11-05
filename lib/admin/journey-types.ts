// lib/admin/journey-types.ts
//
// Shapes only: what panel_journey() and panel_journey_table() (migration 065) return, plus the filters the
// explorer sends. No imports and no runtime code, so the client component can use it without any path to
// the database client.

export type JNode = { pos: number; label: string; sessions: number; visitors: number; page_views: number }
export type JLink = { from_pos: number; from_label: string; to_label: string; sessions: number }
export type JExit = { pos: number; label: string; sessions: number }
export type JPath = { steps: string[]; sessions: number; visitors: number; ended: number }

export type JourneyTree = {
  days: number
  depth: number
  meta: { sessions: number; visitors: number; page_views: number; actions: number; returning_visitors: number; single_step: number }
  nodes: JNode[]
  links: JLink[]
  exits: JExit[]
  continues: JExit[]
  paths: JPath[]
  sources: Array<{ source: string; sessions: number }>
  coverage: { tracking_since: string | null; first_seen: Record<string, string> }
}

export type JourneyTable = {
  days: number
  totals: { sessions: number; visitors: number; page_views: number; actions: number; bounced: number; avg_steps: number | null; returning_visitors: number }
  entries:  Array<{ page: string; source: string; sessions: number; visitors: number; bounced: number }>
  journeys: Array<{ steps: string[]; sessions: number; visitors: number }>
  funnel:   Array<{ ord: number; stage: string; reached: number }>
  actions:  Array<{ label: string; occurrences: number; sessions: number }>
  effects:  Array<{ effect: string; chosen: number; sessions: number }>
  devices:  Array<{ device: string; sessions: number; visitors: number; avg_steps: number | null; bounced: number; started: number; checkout: number }>
  returning: Array<{ returning: boolean; sessions: number; visitors: number; started: number; purchased: number }>
  /** Gift Shop steps from visitor journeys: sessions that reached each. Follows the filters and the selection. */
  gift_journey: Array<{ ord: number; stage: string; reached: number }>
  /** Gift Shop's own server records. Not tied to a browser session, so the filters and selection do not apply to it. */
  gift: {
    starts: number; reached_previews: number; accepted: number; ordered: number; saved_waiting: number; returned_later: number; abandoned: number; resumed_recorded: null
    /** The Gift pipeline's own recorded quality of ready results. */
    quality: { gen_passed: number; gen_below_bar: number; gen_unscored: number; prev_passed: number; prev_below_bar: number; prev_unscored: number }
  }
  coverage: { first_seen: Record<string, { first: string; events: number }> }
}

export type JourneyFilters = {
  days: 1 | 7 | 30 | 90 | 365
  device: 'all' | 'mobile' | 'desktop' | 'tablet' | 'unknown'
  series: 'all' | 'portraits' | 'pets' | 'groups' | 'wallpapers'
  /** 'all' or a lower-case source name such as 'facebook', 'google.com' or 'direct'. */
  source: string
}

/** "The session's step at position `pos` is `label`." A selected node is one; a selected path is several. */
export type JourneyConstraint = { pos: number; label: string }

export type JourneyResponse = {
  ok: boolean
  state: 'ok' | 'not_installed' | 'error'
  tree: JourneyTree | null
  table: JourneyTable | null
}

export const JOURNEY_MAX_DEPTH = 5
export const DEFAULT_FILTERS: JourneyFilters = { days: 7, device: 'all', series: 'all', source: 'all' }
