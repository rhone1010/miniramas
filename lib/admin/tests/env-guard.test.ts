import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const s = vi.hoisted(() => ({ admin: true, writes: [] as any[], failWrite: false }))
vi.mock('@/lib/admin/auth', () => ({ isAdmin: async () => s.admin, getAdminSession: async () => (s.admin ? { id: null, mode: 'legacy' } : null) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }) }))
vi.mock('@/lib/supabase', () => {
  const q = (table: string) => {
    const api: any = {
      update: (row: any) => { api._row = row; api._op = 'update'; return api },
      upsert: async (row: any) => { s.writes.push({ table, op: 'upsert', row }); return { error: s.failWrite ? { message: 'x' } : null } },
      select: () => api, eq: () => api, maybeSingle: async () => ({ data: null, error: null }),
      then: (r: any) => { s.writes.push({ table, op: api._op, row: api._row }); r({ error: s.failWrite ? { message: 'x' } : null }) },
    }
    return api
  }
  return { supabaseAdmin: { from: (t: string) => q(t) } }
})

import { adminEnv, adminEnvInfo, adminWritesAllowed } from '../env'
import { POST as settings } from '../../../app/api/admin/settings/route'
import Panel from '../../../app/admin/panel'

const ENV_KEYS = ['VERCEL_ENV', 'ADMIN_ALLOW_NONPROD_WRITES', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL']
let saved: Record<string, string | undefined>
beforeEach(() => { saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]])); s.admin = true; s.writes = []; s.failWrite = false
  for (const k of ENV_KEYS) delete process.env[k]; delete process.env.ADMIN_SECURITY_V2 })
afterEach(() => { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] } })

const post = (b: unknown) => new Request('http://x/api/admin/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })
const qa = { kind: 'qa', series: 'portraits', source_strictness: 5, render_strictness: 5, qa_enabled: true }
const flag = { kind: 'flag', owner_key: 'owner-1', fulfilment: true }

describe('environment identification', () => {
  it('maps the platform variable, treating anything unrecognised as local', () => {
    process.env.VERCEL_ENV = 'production'; expect(adminEnv()).toBe('production')
    process.env.VERCEL_ENV = 'preview';    expect(adminEnv()).toBe('preview')
    process.env.VERCEL_ENV = 'development'; expect(adminEnv()).toBe('local')
    delete process.env.VERCEL_ENV;         expect(adminEnv()).toBe('local')
  })
  it('shows a masked database reference and never a key', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://abcdefghijklmnop.supabase.co'
    process.env.VERCEL_ENV = 'production'
    const info = adminEnvInfo()
    expect(info.database).toBe('abcd…mnop')
    expect(JSON.stringify(info)).not.toMatch(/key|secret|token/i)
  })
  it('writes follow the environment and the explicit override', () => {
    process.env.VERCEL_ENV = 'production'; expect(adminWritesAllowed()).toBe(true)
    process.env.VERCEL_ENV = 'preview';    expect(adminWritesAllowed()).toBe(false)
    process.env.ADMIN_ALLOW_NONPROD_WRITES = '1'
    expect(adminWritesAllowed()).toBe(true)
    expect(adminEnvInfo()).toMatchObject({ env: 'preview', writesAllowed: true, overridden: true })
    process.env.ADMIN_ALLOW_NONPROD_WRITES = 'true'    // only the exact value "1" counts
    expect(adminWritesAllowed()).toBe(false)
  })
})

describe('settings route authorization and write restrictions', () => {
  it('401 without an admin session, before anything else', async () => {
    s.admin = false; process.env.VERCEL_ENV = 'production'
    expect((await settings(post(qa))).status).toBe(401)
    expect(s.writes).toHaveLength(0)
  })
  it('production: writes go through', async () => {
    process.env.VERCEL_ENV = 'production'
    expect((await settings(post(qa))).status).toBe(200)
    expect((await settings(post(flag))).status).toBe(200)
    expect(s.writes.map(w => w.table)).toEqual(['qa_settings', 'account_flags'])
  })
  it('preview: 403 writes_disabled and nothing written', async () => {
    process.env.VERCEL_ENV = 'preview'
    const res = await settings(post(qa))
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'writes_disabled', env: 'preview' })
    expect((await settings(post(flag))).status).toBe(403)
    expect(s.writes).toHaveLength(0)
  })
  it('local development: 403 as well', async () => {
    expect((await settings(post(qa))).status).toBe(403)
    expect(s.writes).toHaveLength(0)
  })
  it('the override re-enables writes outside production', async () => {
    process.env.VERCEL_ENV = 'preview'; process.env.ADMIN_ALLOW_NONPROD_WRITES = '1'
    expect((await settings(post(qa))).status).toBe(200)
  })
  it('existing validation is unchanged', async () => {
    process.env.VERCEL_ENV = 'production'
    expect((await settings(post({ ...qa, series: undefined }))).status).toBe(400)
    expect((await settings(post({ ...qa, source_strictness: 11 }))).status).toBe(400)
    expect((await settings(post({ ...qa, render_strictness: 0 }))).status).toBe(400)
    expect((await settings(post({ kind: 'flag', fulfilment: true }))).status).toBe(400)
    expect((await settings(post({ kind: 'nonsense' }))).status).toBe(400)
    expect(s.writes).toHaveLength(0)
  })
  it('a failed write is still a 500 and nothing is claimed', async () => {
    process.env.VERCEL_ENV = 'production'; s.failWrite = true
    expect((await settings(post(qa))).status).toBe(500)
  })
})

describe('panel rendering', () => {
  const data: any = { overview: null, engine: null, marketing: null, customers: null, fulfilment: null, health: null, controls: null }
  const render = (info?: any) => renderToStaticMarkup(createElement(Panel as any, { data, days: 7, env: 'sandbox', adminEnv: info }))

  it('still renders all seven tabs and the sign-out controls with no banner prop (existing behavior)', () => {
    const html = render()
    for (const t of ['Overview', 'Engine', 'Marketing', 'Customers', 'Fulfilment', 'Health', 'Controls']) expect(html).toContain(t)
    expect(html).toContain('Sign out')
    expect(html).toContain('Sign out everywhere')
    expect(html).toContain('Prodigi sandbox')
    expect(html).not.toContain('env-banner')
  })
  it('production banner is plain; preview says read-only; an override says ENABLED', () => {
    expect(render({ env: 'production', writesAllowed: true, overridden: false, database: 'abcd…mnop' })).toMatch(/data-env="production"[^>]*>Production · database abcd…mnop</)
    expect(render({ env: 'preview', writesAllowed: false, overridden: false, database: null })).toContain('settings are read-only here')
    expect(render({ env: 'local', writesAllowed: true, overridden: true, database: null })).toContain('ENABLED by override')
  })
})
