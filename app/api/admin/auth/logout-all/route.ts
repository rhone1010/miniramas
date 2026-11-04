// app/api/admin/auth/logout-all/route.ts
//
// "Sign out everywhere": revokes every Admin session, including this one.
// Requires a valid Admin session. Only meaningful with ADMIN_SECURITY_V2; the original
// stateless cookie cannot be revoked, so there the route says so (409) instead of
// pretending. The remedy in that mode is rotating ADMIN_COOKIE_SECRET.

import { NextResponse } from 'next/server'
import { isAdmin, signOutEverywhere } from '@/lib/admin/auth'
import { beginAudit } from '@/lib/admin/audit'

export const runtime = 'nodejs'

export async function POST() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  // Recorded BEFORE the revoke, because the revoke ends the session that identifies the caller.
  // Best effort here: being unable to audit must not stop an operator from locking everyone out.
  const audit = { action: 'auth.sign_out_everywhere', target: null, before: null, after: null }
  try { await beginAudit(audit) } catch { /* logged inside beginAudit */ }

  try {
    const revoked = await signOutEverywhere()
    if (revoked === null) {
      return NextResponse.json({ error: 'sessions_not_revocable' }, { status: 409 })
    }
    return NextResponse.json({ ok: true, revoked })
  } catch (err) {
    console.error('[admin/logout-all] failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'revoke_failed' }, { status: 503 })
  }
}
