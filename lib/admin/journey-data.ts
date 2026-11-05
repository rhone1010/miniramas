// lib/admin/journey-data.ts
//
// Server only. Fetches the two journey reports (migration 065) for one set of filters. Until 065 is applied
// the answer is state 'not_installed' and nothing else in the Admin is affected.

import { rpcState } from './panel-data'
import type { JourneyTree, JourneyTable, JourneyResponse } from './journey-types'
import type { ParsedJourneyQuery } from './journey-params'
import { JOURNEY_MAX_DEPTH } from './journey-types'

export async function loadJourney(q: ParsedJourneyQuery): Promise<JourneyResponse> {
  const { filters: f, where } = q
  const common = {
    days: f.days,
    p_device: f.device === 'all' ? null : f.device,
    p_series: f.series === 'all' ? null : f.series,
    p_source: f.source === 'all' ? null : f.source,
  }
  const [tree, table] = await Promise.all([
    q.parts === 'table' ? Promise.resolve({ data: null, state: 'ok' as const }) : rpcState<JourneyTree>('panel_journey', { ...common, p_depth: JOURNEY_MAX_DEPTH }),
    rpcState<JourneyTable>('panel_journey_table', { ...common, p_where: where }),
  ])
  const state = tree.state === 'not_installed' || table.state === 'not_installed' ? 'not_installed'
    : tree.state === 'ok' && table.state === 'ok' ? 'ok' : 'error'
  return { ok: state === 'ok', state, tree: tree.data, table: table.data }
}
