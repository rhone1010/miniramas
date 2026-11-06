-- 071: Admin "Needs attention": widen the incident workflow statuses in admin_incident_acks (created by 070).
--
-- NOT APPLIED until you run it. Apply AFTER 070. Changes ONE constraint on ONE table; no row, column, grant or other object is touched.
-- Re-runnable. Existing rows (reasons test / resolved / known) stay valid.
--
-- The workflow statuses are: urgent (stays in the active queue), known, test, resolved (leave the active queue), archived (history).
-- Until this is applied, Admin still works with the three 070 statuses; choosing Urgent or Archived tells you this migration is needed.
begin;

alter table public.admin_incident_acks drop constraint if exists admin_incident_acks_reason_check;
alter table public.admin_incident_acks add constraint admin_incident_acks_reason_check
  check (reason in ('urgent', 'known', 'test', 'resolved', 'archived'));

commit;
