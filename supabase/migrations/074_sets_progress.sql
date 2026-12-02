-- 074: Sets progress ledger. NOT APPLIED. Needs the owner's approval: Preview and Production share this database.
-- Additive: two new tables, no change to any existing object. Without them the app derives progress from finished artwork and writes nothing.
-- Reward redemption is deliberately absent until its rules are approved.
-- Rollback: drop table public.set_awards; drop table public.set_progress;
begin;

create table if not exists public.set_progress (
  user_id             uuid        not null references auth.users(id) on delete cascade,
  set_id              text        not null,
  edition             text        not null check (edition in ('portraits', 'pets', 'groups', 'cross')),
  family              text        not null,
  first_completed_at  timestamptz not null default now(),
  primary key (user_id, set_id, edition, family)
);

create table if not exists public.set_awards (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  set_id     text        not null,
  edition    text        not null check (edition in ('portraits', 'pets', 'groups', 'cross')),
  earned_at  timestamptz not null default now(),
  primary key (user_id, set_id, edition)
);

-- Server only: row level security with no policies, and no browser-role privileges.
alter table public.set_progress enable row level security;
alter table public.set_awards   enable row level security;
revoke all on public.set_progress, public.set_awards from public, anon, authenticated;
grant select, insert on public.set_progress, public.set_awards to service_role;

commit;
