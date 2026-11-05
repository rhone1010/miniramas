// lib/admin/env.ts
//
// Which environment is this Admin running in, and may it change settings?
//
// Preview deployments and local development are treated as sharing the Production
// database until proven otherwise (repo docs describe one shared Supabase project). An
// Admin write from Preview or a laptop is therefore a Production write, so settings
// writes are refused unless the deployment is Production OR ADMIN_ALLOW_NONPROD_WRITES=1
// is set deliberately.
//
// Pure: no Supabase import, so the client panel can import the type.

export type AdminEnvName = 'production' | 'preview' | 'local'

export type AdminEnvInfo = {
  env: AdminEnvName
  writesAllowed: boolean
  /** True when writes are allowed outside Production only because of the override variable. */
  overridden: boolean
  /** Masked Supabase project reference, e.g. "dqct…yfv". Not a secret; shown so the operator can see WHICH database. */
  database: string | null
  /** Secure sessions: 'off' (original), 'active', or 'flag_on_migration_missing' (flag set but 063 not installed, so still original). */
  sessions?: 'off' | 'active' | 'flag_on_migration_missing'
}

export function adminEnv(): AdminEnvName {
  // VERCEL_ENV is set by the platform. Absent means a local `next dev` / `next start`.
  const v = process.env.VERCEL_ENV
  if (v === 'production') return 'production'
  if (v === 'preview') return 'preview'
  return 'local'
}

export function nonProdWritesAuthorized(): boolean {
  return process.env.ADMIN_ALLOW_NONPROD_WRITES === '1'
}

export function adminWritesAllowed(): boolean {
  return adminEnv() === 'production' || nonProdWritesAuthorized()
}

function databaseLabel(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  if (!url) return null
  try {
    const ref = new URL(url).hostname.split('.')[0]
    if (!ref) return null
    return ref.length > 8 ? `${ref.slice(0, 4)}…${ref.slice(-4)}` : ref
  } catch {
    return null
  }
}

export function adminEnvInfo(): AdminEnvInfo {
  const env = adminEnv()
  return {
    env,
    writesAllowed: adminWritesAllowed(),
    overridden: env !== 'production' && nonProdWritesAuthorized(),
    database: databaseLabel(),
  }
}
