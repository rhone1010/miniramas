# Admin Phase 1: implementation report, 2026-11-04

Branch `cc/admin-phase1` from `b2bb6c7a`, worktree `E:/Dev/_recovery-staging/admin-phase1`. Nothing applied, nothing deployed, no remote or Production change. Codex's worktree was not touched.

## 1. Commits

| # | Hash | Change |
|---|---|---|
| 1 | `1f117fd6` | Login lands on `/admin` (was the deleted `/admin/store`); stale "miniRama / bundle catalog" text replaced |
| 2 | `c068a8c9` | Migration `063_admin_security.sql` (not applied) and the server-only store behind it |
| 3 | `4d243da6` | Revocable database-backed sessions, logout, sign-out-everywhere (`ADMIN_SECURITY_V2`) |
| 4 | `aa84e6b6` | Database-backed login rate limiting (`ADMIN_SECURITY_V2`) |
| 5 | `2b930c96` | Environment banner and refusal of settings writes outside Production |
| 6 | `f6dbc393` | Settings audit trail (`ADMIN_SECURITY_V2`) |

## 2. Migration

- File: `supabase/migrations/063_admin_security.sql`. Number verified as the next free one: 001 to 062 are used across all local and remote branches (060 and 061 each mean different files on different branches); no branch uses 063.
- Dependencies: none. No other table, function or extension beyond built-in `gen_random_uuid()`. Independent of 054 and of 046 to 062.
- Forward-only and idempotent (`create ... if not exists`). Creates three tables and indexes, alters nothing existing.
- Tables: `admin_login_attempts`, `admin_sessions`, `admin_audit_log`.
- Access: RLS on, no policy, all privileges revoked from PUBLIC, anon, authenticated and service_role, then explicit grants to `service_role` only: attempts select/insert/delete; sessions select/insert/update/delete; **audit log select/insert only (append-only for the API)**.
- Never stored: passwords, raw session tokens, the cookie secret, raw IP addresses (IPs are kept as a keyed hash).

## 3. How the pieces behave

| Area | Behavior |
|---|---|
| Flag | `ADMIN_SECURITY_V2=1` turns on database sessions, database login throttling and the required audit. Unset (default) is the original behavior, so the code can be deployed before 063 is applied. |
| Sessions | Random 256-bit token in the existing cookie; only an HMAC-SHA-256 of it (keyed with `ADMIN_COOKIE_SECRET`) is stored. Valid only while the row exists, is unrevoked and unexpired (7 days, as before). Any database error means signed out. A legacy cookie is not accepted in v2. `last_seen_at` refreshes at most every 5 minutes. Expired rows are pruned opportunistically. |
| Logout | Revokes the row; the cookie is cleared even if the revoke fails, and a failed revoke returns 503 instead of claiming success. |
| Sign out everywhere | `POST /api/admin/auth/logout-all` and a panel button. Requires a session. Revokes every session. In legacy mode returns 409 (a stateless cookie cannot be revoked). |
| Rate limit | 8 attempts per 15 min per client and 60 in total. The attempt is inserted, then counted, then the password is checked, so bursts cannot slip under the limit and a locked-out client learns nothing (the right password also gets 429 + `Retry-After`). A client over its own limit is not added to the global count. A correct sign-in clears that client's count. Database error: 503. |
| Environment | `VERCEL_ENV` production, preview, otherwise local. Banner shows environment and a masked database reference. `/api/admin/settings` returns 403 `writes_disabled` unless Production or `ADMIN_ALLOW_NONPROD_WRITES=1` (exact value). **This guard is not behind the v2 flag; it is active on deploy.** |
| Audit | Row written before each change (qa, flag, print_upscale, print_upscale_clear): session id, action, target, before and after of the settings fields, environment. If the row cannot be written the change is refused (503 `audit_unavailable`). A failed apply leaves a linked `failed` row. A `requested` row with no `failed` follow-up is a change that went through. Sign-out-everywhere is recorded best effort. |

## 4. Tests

Focused Admin suite, run with a dead local Supabase address (`127.0.0.1:9`) so nothing could reach the shared database. All tests use a mocked client or an in-memory store; no test writes to any database.

```
lib/admin/tests/login-redirect.test.ts     4
lib/admin/tests/security-store.test.ts    10   (store queries + migration text checks)
lib/admin/tests/auth-sessions.test.ts     22   (login success/failure, expiry, revocation, logout, sign-out-everywhere, unauthorized API)
lib/admin/tests/login-throttle.test.ts    12   (limits across independent requests, windows, lockout of right password, fail closed)
lib/admin/tests/env-guard.test.ts         12   (environments, write restrictions, validation unchanged, panel renders)
lib/admin/tests/settings-audit.test.ts    10   (audit before write, failure handling, flag off)
lib/v1/print/upscale/admin-routes.test.ts 11   existing, passes (one line added: sets the override)
Total: 81 passed (70 new + 11 existing), 0 failed, 7 files
```

Full repository suite, same dead-address setup, base `b2bb6c7a` versus this branch:

| | files | tests passed | tests failed | failing files |
|---|---|---|---|---|
| base `b2bb6c7a` | 209 | 2255 | 214 | 32 |
| `cc/admin-phase1` | 215 | 2325 | 214 | 32 |

The failing set is identical in both: **no test that passed on the base fails on this branch.** The 214 failures are pre-existing and unrelated to Admin; the ones inspected need a real test database (the dead address refuses connections) or hash CRLF-checked-out files (`wallpapers-pets-compat`). The branch adds 6 files and 70 passing tests.

## 5. Compatibility and deployment considerations

1. **Behavior that changes on deploy, with the flag off:** Preview and local development can no longer save Controls settings or print-upscale settings (403 `writes_disabled`). Production is unaffected. Set `ADMIN_ALLOW_NONPROD_WRITES=1` only on purpose. The login redirect fix and the banner also take effect immediately.
2. **Behavior that changes when the flag is turned on:** every existing Admin cookie stops working, so you sign in again once. New sessions need migration 063.
3. Preview and Production share one database, so 063 applies to both. Turn the flag on for Production first; Preview can stay legacy.
4. `ADMIN_COOKIE_SECRET` keys session-token hashes and address hashes. Rotating it ends all sessions (any mode) and effectively resets the rate-limit buckets.
5. Lockout recovery: wait 15 minutes, or run `delete from public.admin_login_attempts;` in the SQL Editor. A spread-out guessing run that reaches 60 attempts in 15 minutes locks sign-in for everyone until the window passes (a deliberate trade for a login with one shared password).
6. The client address comes from `x-vercel-forwarded-for` (set by the platform). Off Vercel it falls back to `x-real-ip`, then `x-forwarded-for`, which a caller could forge, so rate limiting is only as strong as that header outside Vercel.
7. A simultaneous burst larger than the limit may refuse even legitimate attempts in that burst (insert-then-count errs toward refusing). Not a bypass.
8. **Not changed, by scope:** the print-assets review/approve route (`/api/admin/print-assets` POST) is not covered by the environment write guard or the audit; the `rejection-patterns` header-key route; Stripe, Prodigi, generation, customer sessions; Community heart functions and legacy-table permissions.
9. A pre-existing TypeScript error in `app/admin/panel.tsx` (`cost_per_kept`, `renders_per_kept` missing from the `Engine` type) is on the base commit and was left alone.
10. Tests need `TEST_SUPABASE_URL` and `TEST_SUPABASE_SERVICE_ROLE_KEY` (the repository's `vitest.setup.ts` insists on them). There is no `.env.test` in the worktree; I supplied a dead address on the command line.

## 6. Exact steps before enabling the new session system

1. Review `063_admin_security.sql`. Apply it in the SQL Editor of the shared project (your action).
2. Verify (read-only):
   ```sql
   select c.relname, c.relrowsecurity as rls_on,
          has_table_privilege('anon', c.oid, 'select') as anon_select,
          has_table_privilege('authenticated', c.oid, 'select') as auth_select,
          has_table_privilege('service_role', c.oid, 'insert') as service_insert
   from pg_class c join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where c.relname in ('admin_login_attempts','admin_sessions','admin_audit_log') order by 1;
   -- expect 3 rows: rls_on true, anon_select false, auth_select false, service_insert true
   ```
3. Merge and deploy the code with the flag still OFF. Confirm: `/admin/login` signs in and lands on `/admin`; the banner shows the environment; the original cookie still works.
4. Set `ADMIN_SECURITY_V2=1` for the **Production** environment only. Redeploy. Sign in again.
5. Confirm: a row appears in `admin_sessions` (token_hash only); a wrong password nine times in a row returns 429; "Sign out everywhere" then a reload of `/admin` sends you to login; one Controls change produces a `requested` row in `admin_audit_log`.
6. Rollback: unset `ADMIN_SECURITY_V2` and redeploy. Legacy cookies work again; the three tables are simply unused.
