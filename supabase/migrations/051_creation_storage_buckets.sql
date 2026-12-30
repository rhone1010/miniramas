-- supabase/migrations/051_creation_storage_buckets.sql
--
-- Creates the two private storage buckets used by the Rev 16 creation pipeline.
-- Both buckets are service-role-only: no anonymous or authenticated-user RLS
-- policies are needed because all reads and writes go through supabaseAdmin
-- (service-role key) inside API routes, never from the browser.
--
-- creation-sources  — customer source images uploaded at checkout time.
--                     Soft TTL: objects are scoped by {ownerId}/{uuid}.{ext}
--                     and the expiresAt is tracked in creation_basket_lines
--                     (source_ref_snapshot). No hard bucket lifecycle needed
--                     while volume is small; add a lifecycle rule when billing
--                     confirms the 7-day TTL policy.
--
-- creation-results  — completed render outputs written by dispatchCreationJob.
--                     Served exclusively through the authenticated API route
--                     /api/v1/creation-results/[jobId], which verifies
--                     ownership and access_state before streaming.
--
-- NOT APPLIED to production. Apply after migration 050 and integration testing.
-- LOCAL REVIEW REVISION, 2026-12-30

insert into storage.buckets (id, name, public)
values
  ('creation-sources', 'creation-sources', false),
  ('creation-results', 'creation-results', false)
on conflict (id) do nothing;
