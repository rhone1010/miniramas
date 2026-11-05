# Admin Phase 1: implementation report, 2026-11-04 (with final corrections)

Branch `cc/admin-phase1` from `b2bb6c7a`, worktree `E:/Dev/_recovery-staging/admin-phase1`. Nothing applied, nothing deployed, no remote or Production change. Codex's worktree was not touched.

## 1. Commits

| # | Hash | Change |
|---|---|---|
| 1 | `1f117fd6` | Login lands on `/admin` (was the deleted `/admin/store`); stale "miniRama / bundle catalog" text replaced |
| 2 | `c068a8c9` | Migration `063_admin_security.sql` (not applied) and the server-only store behind it |
| 3 | `4d243da6` | Revocable database-backed sessions, logout, sign-out-everywhere |
| 4 | `aa84e6b6` | Database-backed login rate limiting |
| 5 | `2b930c96` | Environment banner; settings writes refused outside Production |
| 6 | `f6dbc393` | Settings audit trail |
| 7 | `f60bc292` | First version of this report |
| 8 | `258662ee` | **Correction 3 and 5:** inert until 063 is installed; distributed-guessing policy |
| 9 | `09b24f46` | **Correction 1 and 2:** write guard and audit for print-assets approve, reject, retry |
| 10 | `1f8a3a14` | **Correction 4:** Engine card type errors fixed; banner shows secure-session state |

## 2. Migration 063

- File `supabase/migrations/063_admin_security.sql`. 063 is the next free number: 001 to 062 are used across all branches (060 and 061 each mean different files on different branches); no branch uses 063.
- Depends on nothing (only built-in `gen_random_uuid()`); independent of 054 and of 046 to 062. Forward-only and idempotent; alters no existing object.
- Tables `admin_login_attempts`, `admin_sessions`, `admin_audit_log`. RLS on, no policy; every privilege revoked from PUBLIC, anon, authenticated and service_role, then explicit service_role grants only. **The audit log is select/insert only for the API (append-only).**
- Never stored: passwords, raw session tokens, the cookie secret, raw IP addresses (keyed hashes only).
- Changed since the first report: one added index `admin_sessions_client_idx (ip_hash, created_at desc)` for the known-client lookup. Still not applied.

## 3. Corrections made

### 3.1 Environment write guard on every Admin mutation (correction 1)

Inventory of every mutating handler under `app/api/admin`:

| Route | Changes | Guard |
|---|---|---|
| `settings` POST | shared settings (qa, flags, print upscale) | session, **environment guard**, audit |
| `print-assets` POST (approve, reject, retry) | shared print jobs; **approval places a real print order** | session, **environment guard (new)**, audit (new) |
| `auth/login`, `auth/logout`, `auth/logout-all` | Admin's own sessions only | session; deliberately NOT environment-guarded (see 6.6) |
| `incidents/[id]` GET, `rejection-patterns` GET, `auth/check` GET, `print-assets` GET | read only | session or key |

`print-assets` POST returns `403 writes_disabled` outside Production unless `ADMIN_ALLOW_NONPROD_WRITES=1`, checked after the session and before the body is read. A test inventories every `POST/PUT/PATCH/DELETE` under `app/api/admin` and **fails if a new one is added without being classified**, and checks the guard precedes the body read.

### 3.2 Audit on consequential mutations (correction 2)

`print-assets` review (approved or rejected) and reset (retry) write the audit row first (session, action `print_assets.review` / `print_assets.reset`, job id, before: status, order, SKU, attempts; after: the decision and the first 500 characters of the note). If the row cannot be written the action is refused with `503 audit_unavailable` and nothing changes, including no order placed. After an approval the order result is recorded in a linked `recorded` row; a review that throws after auditing leaves a linked `failed` row. Settings keep the same behavior. A `requested` row with no `failed` follow-up is an action that went through.

### 3.3 Global login-attempt policy (correction 3)

Selected policy (code comment in `lib/admin/login-throttle.ts` is the source of truth):

| Limit | Rule | Why |
|---|---|---|
| Per client | 8 attempts per 15 min from one client. All attempts count; recorded before counting and before the password is checked. | Stops one address guessing. A locked-out client learns nothing (even the right password gets 429). |
| Distributed | 60 **failed** passwords per 15 min across all clients. Reached: refuse only clients the operator has **not** signed in from in the last 30 days. | Caps a spread-out guessing run at 5,760 tries a day. Because only failures count and known clients are exempt, an attacker cannot lock the operator out of their usual device. |

Previously every attempt, good or bad, from any client counted toward 60 and locked everyone out. Now refused attempts and successful sign-ins add nothing, and a client already refused adds nothing, so one noisy address cannot move the global count.

Residual risk, stated plainly: an attacker who reaches 60 failures blocks the operator **only if they sign in from a new address** (new network, VPN, phone data). That is a lockout of at most 15 minutes. **Recovery**, any one of:
1. wait 15 minutes (the window slides);
2. sign in from a device or network used before;
3. in the SQL Editor: `delete from public.admin_login_attempts where bucket = 'global';` (or `delete from public.admin_login_attempts;` to clear every bucket).

"Known client" is a keyed hash of the address stored on the operator's own session rows; it is pruned about 37 days after sign-in. Guessing risk beyond this policy is a password-strength matter: use a long random `ADMIN_PASSWORD`.

### 3.4 TypeScript errors in `panel.tsx` (correction 4)

Cause: commit `effb0c7a` changed `panel_engine()` and the `Engine` type to `cost_per_render` / `cost_per_passed` but left two cards reading the removed `cost_per_kept` / `renders_per_kept`. Result: three `tsc` errors **and** two cards that always showed a dash. Fixed as a contract correction; no SQL, calculation or other card changed:

| Before | After |
|---|---|
| "Cost per kept piece" (`cost_per_kept`, always a dash) | "Cost per render" = `cost_per_render`, subtitle "`$cost_per_passed` per passed render" |
| "Renders per kept piece" (`renders_per_kept`, always a dash) | "Kept pieces" = `kept_pieces`, subtitle "N renders · N attributed" |

This **is a visible change** on the Engine tab (two cards now show numbers the database already computes). `tsc` reports no error in any Admin file. If you would rather keep the old card titles and only silence the types, say so.

### 3.5 The new code cannot become active before 063 is installed (correction 5)

`ADMIN_SECURITY_V2=1` is necessary but no longer sufficient (`lib/admin/security-mode.ts`). Activation requires the flag **and** the three tables, checked against the database:

| Flag | Tables | Result |
|---|---|---|
| unset | any | Original behavior. The database is never asked. |
| set | missing | **Inactive: original behavior.** Log warning, banner says "SECURE SESSIONS NOT ACTIVE: migration 063 is not installed". No new table is touched, nothing errors, no one is locked out. |
| set | present | Active. |
| set | cannot tell (timeout, permission, outage) | Treated as **active**: sign-in, sessions and audit fail closed. A transient fault never downgrades to the weaker mode. |

Only a clear "relation does not exist" (PostgREST `PGRST205`, Postgres `42P01`, or the matching message) counts as missing. A ready answer is reused for 5 minutes; a missing answer is rechecked every 30 seconds, so applying 063 activates the system by itself within about 30 seconds. Existing cookies stop working at that moment (one re-sign-in).

## 4. Tests

All with mocks or an in-memory store, under a dead local Supabase address (`127.0.0.1:9`); none can reach the shared database.

```
lib/admin/tests/login-redirect.test.ts        4
lib/admin/tests/security-store.test.ts       15   store queries, readiness probe, migration text checks
lib/admin/tests/auth-sessions.test.ts        22   login success/failure, expiry, revocation, logout, sign-out-everywhere, unauthorized API
lib/admin/tests/login-throttle.test.ts       18   per-client and distributed policy, known clients, recovery, fail closed
lib/admin/tests/env-guard.test.ts            12   environments, settings write restrictions, validation unchanged, panel renders
lib/admin/tests/settings-audit.test.ts       10   audit before write, failure handling, flag off
lib/admin/tests/print-assets-guard.test.ts   12   guard, audit before approve/reject/retry, failure handling, mutation inventory
lib/admin/tests/security-mode.test.ts        10   inert without 063, activates after, fails closed on faults
lib/admin/tests/panel-engine.test.ts         8   Engine cards, removed names gone, banner state
lib/v1/print/upscale/admin-routes.test.ts    11   existing
Total: 122 passed, 0 failed (10 files)
```

`tsc --noEmit`: no error in any file under `lib/admin`, `app/admin` or `app/api/admin`.

Full repository suite, base `b2bb6c7a` versus this branch: see section 7.

## 5. Final deployment sequence

Nothing below has been done. Every step needs your action.

1. **Review and apply** `063_admin_security.sql` in the SQL Editor of the shared project. It is safe to apply before or after the code ships: until the code is deployed nothing reads the tables.
2. **Verify** (read-only):
   ```sql
   select c.relname, c.relrowsecurity as rls_on,
          has_table_privilege('anon', c.oid, 'select') as anon_select,
          has_table_privilege('authenticated', c.oid, 'select') as auth_select,
          has_table_privilege('service_role', c.oid, 'insert') as service_insert,
          has_table_privilege('service_role', c.oid, 'update') as service_update
   from pg_class c join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where c.relname in ('admin_login_attempts','admin_sessions','admin_audit_log') order by 1;
   -- 3 rows: rls_on true, anon_select false, auth_select false, service_insert true;
   -- service_update true for admin_sessions only (false for the other two)
   ```
3. **Merge and deploy** the branch with `ADMIN_SECURITY_V2` **unset**. Check: `/admin/login` signs in and lands on `/admin`; the banner shows the environment; the original session cookie still works; Controls and print-assets work in Production.
4. **Expect these visible changes on deploy**, flag or not: Preview and local development can no longer save Controls settings or approve, reject or retry print jobs (403 `writes_disabled`); the Engine tab's two cost cards show numbers; "Sign out everywhere" appears (answers 409 until step 5).
5. **Turn it on** by setting `ADMIN_SECURITY_V2=1` for the **Production** environment only and redeploying. Within about 30 seconds the banner reads "secure sessions on". Every existing Admin cookie stops working; sign in again once. (If you set the flag before step 1, nothing breaks: the banner says 063 is not installed and the original behavior stays.)
6. **Confirm:** a row in `admin_sessions` with only a `token_hash`; nine wrong passwords from one address return 429; "Sign out everywhere" then a reload of `/admin` goes to login; one Controls change adds a `requested` row to `admin_audit_log`; one print-assets decision adds a `requested` row (and, for an approval, a `recorded` row with the order result).
7. **Rollback:** unset `ADMIN_SECURITY_V2` and redeploy; the original cookie works again and the tables sit unused. Rotating `ADMIN_COOKIE_SECRET` ends every session in either mode.
8. Leave Preview on the original behavior until you want otherwise; Preview shares the database but not the flag unless you set it there.

## 6. Compatibility and considerations

1. The environment guard is **not** behind the flag; it is active on deploy (see step 4 above). `ADMIN_ALLOW_NONPROD_WRITES=1` (exact value) re-enables writes outside Production on purpose.
2. Preview and Production share one database, so 063 applies to both, and sessions are shared if both run v2.
3. `ADMIN_COOKIE_SECRET` keys the session-token and address hashes. Rotating it ends all sessions and resets the "known client" memory.
4. The client address comes from `x-vercel-forwarded-for` (set by the platform). Off Vercel it falls back to `x-real-ip` then `x-forwarded-for`, which a caller could forge, so the per-client limit is only as strong as that header there.
5. A simultaneous burst larger than the limit may refuse legitimate attempts in that burst (insert-then-count errs toward refusing). It is not a bypass.
6. Sign-out-everywhere is not environment-guarded on purpose: sessions are shared across environments, and revoking them is a protective action that should work from anywhere you can sign in. Login and logout only touch Admin's own sessions.
7. Not changed, by scope: the `rejection-patterns` header-key route (read only, own gate); Stripe, Prodigi, generation, customer sessions; Community heart functions and legacy-table permissions. The make-it-right admin route exists on a different branch and is not in this base; when it is merged it must be added to the mutation inventory test, which will fail until it is.
8. Tests need `TEST_SUPABASE_URL` and `TEST_SUPABASE_SERVICE_ROLE_KEY` (the repository's `vitest.setup.ts` insists on them). No `.env.test` exists in the worktree; a dead address was supplied on the command line.

## 7. Full repository suite against the base

Same dead-address setup, run on the base `b2bb6c7a` and on this branch at `1f8a3a14`.

| | files | tests passed | tests failed | failing files |
|---|---|---|---|---|
| base `b2bb6c7a` | 209 | 2255 | 214 | 32 |
| `cc/admin-phase1` | 218 | 2366 | 214 | 32 |

The failing set is identical in both: **no test that passed on the base fails on this branch.** The 214 failures pre-date this work and are unrelated to Admin; those inspected need a real test database (the dead address refuses connections) or hash CRLF-checked-out files (`wallpapers-pets-compat`). The branch adds 9 test files and 111 passing tests.
