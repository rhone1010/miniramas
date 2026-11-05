-- 063_admin_security.sql
--
-- ADMIN SECURITY TABLES. NOT APPLIED. Forward-only and idempotent (create ... if not exists). No existing object is altered.
--
-- Supports three things in the existing Admin panel (lib/admin/*, app/api/admin/*):
--   1. admin_login_attempts  database-backed login rate limiting that works on serverless (an in-memory counter does not).
--   2. admin_sessions        revocable Admin sessions. Only a keyed HASH of the session token is stored, never the token.
--   3. admin_audit_log       append-only record of administrative settings changes (who, what, before, after, which environment).
--
-- NUMBER. 063 is the next free number: 001 to 062 exist across the repository's branches (060 and 061 each mean different files on different branches) and no branch uses 063.
-- DEPENDS ON nothing: no other table, function or extension beyond gen_random_uuid() (built in to Postgres 13+).
--
-- ACCESS. Server only. RLS is enabled with no policy, and anon / authenticated / PUBLIC hold nothing, so these tables are closed to the Data API for every browser role.
-- service_role gets exactly what the code needs (follows the rule in 054: revoke browser roles, grant service_role explicitly). The audit log is APPEND-ONLY for the API:
-- service_role can insert and read, never update or delete.
--
-- WHAT IS NEVER STORED: passwords, raw session tokens, the cookie secret, raw IP addresses. IPs are kept only as a keyed hash.
--
-- Nothing reads these tables until ADMIN_SECURITY_V2=1 is set AND these tables exist (the code checks for them and stays on the original behavior if they do not) (see docs/GOVERNANCE/ADMIN-PHASE1-IMPLEMENTATION-2026-11-04.md). Applying this file alone changes no behavior.

begin;

-- 1. Login attempts: one row per attempt per bucket ('ip:<hash>' and 'global'). The server inserts a row, then counts rows in the window.
create table if not exists public.admin_login_attempts (
  id          uuid primary key default gen_random_uuid(),
  bucket      text not null,
  created_at  timestamptz not null default now()
);
create index if not exists admin_login_attempts_bucket_idx on public.admin_login_attempts (bucket, created_at desc);
create index if not exists admin_login_attempts_created_idx on public.admin_login_attempts (created_at);

-- 2. Sessions: validity is decided here, not in the cookie. Revocation is an update of revoked_at.
create table if not exists public.admin_sessions (
  id              uuid primary key default gen_random_uuid(),
  token_hash      text not null unique,
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  expires_at      timestamptz not null,
  revoked_at      timestamptz,
  revoked_reason  text,
  ip_hash         text,
  user_agent      text,
  constraint admin_sessions_expiry_after_creation check (expires_at > created_at)
);
create index if not exists admin_sessions_active_idx on public.admin_sessions (expires_at) where revoked_at is null;
-- The login throttle asks "has the operator signed in from this client before?" (known clients are exempt from the distributed-guessing limit).
create index if not exists admin_sessions_client_idx on public.admin_sessions (ip_hash, created_at desc) where ip_hash is not null;

-- 3. Audit log: append-only.
create table if not exists public.admin_audit_log (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  session_id  uuid,                       -- admin_sessions.id when known; no FK so pruning sessions never touches the record
  action      text not null,              -- 'settings.qa' | 'settings.flag' | 'settings.print_upscale' | 'settings.print_upscale_clear' | 'auth.sign_out_everywhere'
  target      text,                       -- series, owner_key or settings scope
  before      jsonb,                      -- the changed settings fields only
  after       jsonb,
  env         text not null,              -- 'production' | 'preview' | 'local'
  outcome     text not null default 'requested',
  ref_id      uuid,                       -- for a 'failed' row: the 'requested' row it follows
  ip_hash     text,
  constraint admin_audit_log_outcome_check check (outcome in ('requested', 'failed', 'recorded'))
);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_log_target_idx  on public.admin_audit_log (action, target, created_at desc);

alter table public.admin_login_attempts enable row level security;
alter table public.admin_sessions       enable row level security;
alter table public.admin_audit_log      enable row level security;
-- No policies: closed to everyone but the service role.

revoke all on table public.admin_login_attempts from public, anon, authenticated, service_role;
revoke all on table public.admin_sessions       from public, anon, authenticated, service_role;
revoke all on table public.admin_audit_log      from public, anon, authenticated, service_role;

grant select, insert, delete          on table public.admin_login_attempts to service_role;   -- delete: clear a bucket after a successful sign-in, prune old rows
grant select, insert, update, delete  on table public.admin_sessions       to service_role;   -- update: revoke, touch; delete: prune long-dead rows
grant select, insert                  on table public.admin_audit_log      to service_role;   -- append-only

commit;
