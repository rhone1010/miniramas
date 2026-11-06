-- Admin incident workflow (migrations 070 + 071): READ-ONLY checks. Paste into the Supabase SQL Editor. Nothing here writes.
-- Apply 070 first (if not already), then 071. Both are re-runnable.

-- 1. Which workflow statuses does the table accept now?
--    After 071 expect:  CHECK (reason = ANY (ARRAY['urgent','known','test','resolved','archived']))
--    Before 071 (070 only) it lists just known / test / resolved, and Urgent / Archived are refused with a message naming 071.
select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.admin_incident_acks'::regclass and contype = 'c' and conname like '%reason%';

-- 2. Current marks (no revoked_at) versus history (revoked_at set), by status.
select reason,
       count(*) filter (where revoked_at is null)     as current_marks,
       count(*) filter (where revoked_at is not null) as history_rows
from public.admin_incident_acks group by reason order by reason;

-- 3. At most ONE current mark per incident (expect zero rows).
select incident_key, count(*) from public.admin_incident_acks where revoked_at is null group by 1 having count(*) > 1;

-- 4. Browser roles hold nothing on the table (expect anon = false, authenticated = false) and service_role may read/insert/update revoked_at only.
select r,
       has_table_privilege(r, 'public.admin_incident_acks', 'select') as can_select,
       has_table_privilege(r, 'public.admin_incident_acks', 'insert') as can_insert,
       has_table_privilege(r, 'public.admin_incident_acks', 'delete') as can_delete
from (values ('anon'), ('authenticated'), ('service_role')) a(r);

-- 5. Every workflow change the Admin made is also in the audit log (needs migration 063 + ADMIN_SECURITY_V2): newest first.
select created_at, action, target, outcome, after
from public.admin_audit_log where action in ('incident.ack', 'incident.unack') order by created_at desc limit 20;

-- Rollback of 071 only (returns to the three 070 statuses; only valid while no urgent/archived rows exist):
--   alter table public.admin_incident_acks drop constraint admin_incident_acks_reason_check;
--   alter table public.admin_incident_acks add constraint admin_incident_acks_reason_check check (reason in ('test','resolved','known'));
