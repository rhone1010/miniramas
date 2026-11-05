# Admin: Sign in with Google (2026-11-05)

Branch `cc/admin-google-auth`, based on `cc/admin-phase1-prod` (`0378c7ce`), which is the Production baseline `4a7d6ce9` plus Admin Phase 1. Not deployed. No provider setting has been changed. No migration is added or needed.

## How it works

1. The login page shows **Sign in with Google** (a link to `/api/admin/auth/google/start`).
2. `start` asks the existing Supabase Auth Google provider for a sign-in URL whose return address is `/api/admin/auth/google/callback`, and redirects there. It is a different route from the customer `/auth/callback`.
3. `callback` (in order): checks Google sign-in is available; counts the attempt against the per-client rate limit; exchanges the code with Supabase using a cookie jar that cannot write, so no Supabase session cookie is ever set; validates the user with `auth.getUser`; allows only a **Google identity, verified by Google, whose subject ID (`sub`) is in `ADMIN_GOOGLE_SUBS`**; ends the temporary Supabase session; creates the same revocable Admin session as before (same table, cookie, 7-day expiry, logout, sign-out-everywhere); writes the audit row.
4. Email address, email domain, and "is a LITEN customer" never authorize. A customer who signs in with Google is refused with a generic message and a refusal row is logged (subject stored only as a keyed hash prefix).

Every Admin API route still checks the Admin session on the server (`isAdmin()`); nothing in this change touches that.

## Server-side settings (Vercel, Production)

| Variable | Value | Meaning |
|---|---|---|
| `ADMIN_GOOGLE_SUBS` | your Google subject ID(s), comma separated | The allowlist. Unset/empty = Google sign-in is off and nothing changes. Entries that are not plain numbers are ignored. |
| `ADMIN_SECURITY_V2` | `1` | Required. Google sign-in only ever creates database-backed, revocable sessions. |
| `ADMIN_PASSWORD_LOGIN` | `1` only while you need the fallback | Password sign-in is **off by default once Google is available**. It is also automatically on whenever Google is not available (allowlist empty or `ADMIN_SECURITY_V2` off), so a partial setup cannot lock you out. |

## Steps for you (in this order)

### A. Google Cloud Console
Customer Google sign-in already works through Supabase, so the OAuth client very likely exists. Check, and only change what is missing:
1. APIs & Services, Credentials, the OAuth 2.0 Client ID (type Web application) that Supabase's Google provider uses.
2. **Authorized redirect URIs** must contain Supabase's callback: `https://<your-project-ref>.supabase.co/auth/v1/callback`. **Nothing LITEN-specific is added in Google.** The Admin return address is handled by Supabase, not Google.
3. OAuth consent screen: scopes `openid`, `email`, `profile` (the defaults). If the app is in **Testing** status, your Google account must be listed as a test user; if it is **In production**, nothing to do.

### B. Supabase Dashboard
1. Authentication, Providers, **Google**: confirm it is enabled with that client ID and secret. No change expected.
2. Authentication, URL Configuration, **Redirect URLs**: add
   - `https://litenco.com/api/admin/auth/google/callback`
   - `https://www.litenco.com/api/admin/auth/google/callback`
   Do not change the Site URL or remove existing entries. (If you also use `discovery.litenco.com` or `miniramas.litenco.com` for Admin, add those too. The callback returns to the host you started on.)
3. Find your Google subject ID. Sign in once with your Google account on the site (an ordinary customer sign-in creates the Supabase user), then in the SQL Editor run this **read-only** query:
   ```sql
   select u.email, i.provider_id as google_sub
   from auth.identities i join auth.users u on u.id = i.user_id
   where i.provider = 'google' and u.email = 'YOUR-GMAIL@gmail.com';
   ```
   `google_sub` is a long number. That is the value for `ADMIN_GOOGLE_SUBS`. Check it with your own eyes: a wrong ID simply means you are refused.

### C. Vercel (Production only), after approval to deploy
1. Add `ADMIN_GOOGLE_SUBS` (Production). Keep `ADMIN_SECURITY_V2=1`.
2. For the first rollout also add `ADMIN_PASSWORD_LOGIN=1`, so the password still works if Google sign-in misbehaves.
3. Deploy. Sign in with Google. Confirm all seven tabs, logout, and that a second Google account is refused.
4. When satisfied, **remove** `ADMIN_PASSWORD_LOGIN` and redeploy. The password then stops working.

## Rollback
- Fastest: add `ADMIN_PASSWORD_LOGIN=1` and redeploy; or unset `ADMIN_GOOGLE_SUBS`, and the login page is the original password form.
- Or redeploy the previous Production deployment.

## Limits and things to know
- **Removing someone from `ADMIN_GOOGLE_SUBS` does not end sessions they already hold** (sessions do not record who signed in, to avoid a new migration). After removing an ID, press **Sign out everywhere** in the panel. A later migration could add an identity column and re-check the allowlist on every request.
- Anyone who completes Google sign-in on the Admin page is created as an ordinary Supabase user (the same as signing in on the customer site) before being refused. The Admin login page is not linked from the storefront. No customer data is read or changed.
- Refusals and successes are in `admin_audit_log` (`auth.sign_in_denied`, `auth.sign_in_google`). A success that cannot be audited is refused and its session revoked.
- Rate limit: 8 attempts per 15 minutes per client address, counted before any Supabase call. The password-guessing global limit does not apply to Google (there is nothing to guess).
- The real Google round trip cannot be exercised by automated tests. It is covered by mocks of Supabase Auth, so the first real sign-in (step C3) is the end-to-end check.
