// admin-auth-logout-route.ts
// app/api/admin/auth/logout/route.ts
//
// Ends the current session. With ADMIN_SECURITY_V2 the session row is revoked, so a
// copied cookie stops working too. The browser's cookie is cleared either way; if the
// server-side revoke fails the response says so (503) rather than claiming success.

import { NextResponse } from 'next/server'
import { endAdminSession } from '@/lib/admin/auth'

export async function POST() {
  const result = await endAdminSession()
  if (result === 'revoke_failed') {
    return NextResponse.json({ ok: false, error: 'revoke_failed' }, { status: 503 })
  }
  return NextResponse.json({ ok: true, revoked: result === 'revoked' })
}
