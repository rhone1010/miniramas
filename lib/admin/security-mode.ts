// lib/admin/security-mode.ts
//
// Is the v2 security system ACTIVE? It needs BOTH:
//   1. ADMIN_SECURITY_V2=1 (the operator asked for it), and
//   2. migration 063 installed (the three admin_* tables exist).
//
// Without (2) the flag alone would lock the operator out: sessions, the login throttle and the
// audit all need those tables. So when the flag is on but the tables are missing the system
// stays INACTIVE (original behavior) and says so loudly in the log and on the panel banner.
// It becomes active by itself, within a minute, once 063 is applied.
//
// Only a clear "relation does not exist" answer counts as "not installed". Any other database
// problem (timeout, permission, outage) is NOT treated as "not installed": the system is then
// considered active and every protection fails CLOSED. A transient fault can never silently
// downgrade the Admin to the weaker legacy behavior.

import { securityV2Enabled } from './flags'
import { adminStore, storeGeneration } from './security-store'

const READY_TTL_MS = 5 * 60 * 1000
const NOT_READY_RECHECK_MS = 30 * 1000

let cache: { ready: boolean; at: number; generation: number } | null = null

export async function securityV2Active(): Promise<boolean> {
  if (!securityV2Enabled()) return false

  const now = Date.now()
  const gen = storeGeneration()
  if (cache && cache.generation === gen && now - cache.at < (cache.ready ? READY_TTL_MS : NOT_READY_RECHECK_MS)) {
    return cache.ready
  }

  try {
    const ready = await adminStore().schemaReady()
    if (!ready && (!cache || cache.ready || cache.generation !== gen)) {
      console.warn('[admin/security] ADMIN_SECURITY_V2=1 but migration 063 is not installed: staying on the original Admin behavior until it is.')
    }
    cache = { ready, at: now, generation: gen }
    return ready
  } catch (err) {
    // Cannot tell. Do not cache, and do not fall back to the weaker mode: report active so everything fails closed.
    console.error('[admin/security] could not check migration 063 (treating v2 as active, failing closed):', err instanceof Error ? err.message : err)
    return true
  }
}

export type SecurityStatus = 'off' | 'active' | 'flag_on_migration_missing'

/** For the panel banner. */
export async function securityStatus(): Promise<SecurityStatus> {
  if (!securityV2Enabled()) return 'off'
  return (await securityV2Active()) ? 'active' : 'flag_on_migration_missing'
}

export function __resetSecurityModeForTests() {
  cache = null
}
