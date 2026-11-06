// app/admin/login/page.tsx
//
// Server component: which sign-in methods to offer is decided on the server (lib/admin/login-methods.ts),
// so a disabled method is never shown and nothing about the configuration is exposed beyond two booleans.

import { adminLoginMethods } from '@/lib/admin/login-methods'
import { THEME_INIT_SCRIPT } from '@/lib/admin/theme'
import AdminLoginForm from './login-form'

export const dynamic = 'force-dynamic'

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [methods, sp] = await Promise.all([adminLoginMethods(), searchParams])
  const error = typeof sp?.error === 'string' && /^[a-z_]{1,40}$/.test(sp.error) ? sp.error : null
  return (
    <>
      {/* The Admin theme choice (Light / Dark / System) also applies here, before first paint. */}
      <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      <AdminLoginForm google={methods.google} password={methods.password} initialError={error} />
    </>
  )
}
