-- 070: Admin "Needs attention": acknowledgement of incidents (test data, already resolved, known issue).
--
-- NOT APPLIED until you run it. Apply AFTER 068. One new table; no existing object is altered. Re-runnable.
-- NUMBER: 069 is reserved by the unmerged beta studio branch (069_beta_studio_portfolios.sql); this deliberately skips it.
--
-- WHAT IT IS. A note that says "a person looked at this incident and it is a test / already resolved / a known issue". The incident
-- itself is never changed or hidden permanently: the Admin lists acknowledged incidents in a separate "Acknowledged" section, and an
-- acknowledgement lapses (the incident returns to Needs attention) if the incident's status changes after it was acknowledged.
-- It touches NO order, purchase, payment, generation or fulfilment record.
--
-- ACCESS. Server only: RLS enabled with no policy; anon / authenticated / PUBLIC hold nothing. service_role may read, insert, and
-- set revoked_at (nothing else can be updated); it cannot delete. History is therefore kept.
begin;

create table if not exists public.admin_incident_acks (
  id            uuid primary key default gen_random_uuid(),
  incident_key  text not null check (char_length(incident_key) between 3 and 240),
  reason        text not null check (reason in ('test', 'resolved', 'known')),
  note          text check (note is null or char_length(note) <= 500),
  status_at_ack text not null check (char_length(status_at_ack) <= 160),
  env           text not null,
  session_id    uuid,                     -- admin_sessions.id when known; no FK so pruning sessions never touches the record
  created_at    timestamptz not null default now(),
  revoked_at    timestamptz
);

-- At most one ACTIVE acknowledgement per incident; revoked rows stay as history.
create unique index if not exists admin_incident_acks_active_idx on public.admin_incident_acks (incident_key) where revoked_at is null;
create index if not exists admin_incident_acks_created_idx on public.admin_incident_acks (created_at desc);

alter table public.admin_incident_acks enable row level security;
-- No policies: closed to everyone but the service role.

revoke all on public.admin_incident_acks from public, anon, authenticated;
grant select, insert on public.admin_incident_acks to service_role;
grant update (revoked_at) on public.admin_incident_acks to service_role;

commit;
