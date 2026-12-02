-- generation-failures-trend-readonly.sql
-- READ-ONLY. Run in the Supabase SQL Editor, one statement at a time. Nothing here changes a row. No customer data is returned.

-- A. Are failures still happening? Items by day of purchase/creation, last 45 days.
select p.created_at::date as day,
       count(*) as items,
       count(*) filter (where i.status = 'done')   as done,
       count(*) filter (where i.status = 'failed') as failed,
       count(*) filter (where i.status in ('pending', 'rendering')) as unfinished,
       round(100.0 * count(*) filter (where i.status = 'failed') / count(*), 1) as failed_pct
from portfolio_items i
join portfolios p on p.id = i.portfolio_id
where p.created_at > now() - interval '45 days'
group by 1
order by 1 desc;

-- B. Why they failed, and when each reason was first and last seen.
select i.error, count(*) as items, min(p.created_at)::date as first_seen, max(p.created_at)::date as last_seen
from portfolio_items i
join portfolios p on p.id = i.portfolio_id
where i.status = 'failed' and p.created_at > now() - interval '45 days'
group by 1
order by max(p.created_at) desc, count(*) desc;

-- C. Which series and effects failed in the last 14 days.
select p.series, p.origin, i.preset, i.error, count(*) as items
from portfolio_items i
join portfolios p on p.id = i.portfolio_id
where i.status = 'failed' and p.created_at > now() - interval '14 days'
group by 1, 2, 3, 4
order by count(*) desc
limit 30;
