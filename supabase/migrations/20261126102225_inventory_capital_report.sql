-- Inventory turnover + capital allocation measures for any date range.
-- Returns raw measures; L/M/H bands live in src/pages/CapitalReport/cap.ts.
-- SECURITY INVOKER and no anon access: callers only see what RLS already allows.
create or replace function public.fn_inventory_capital_report(p_from date default null, p_to date default null)
returns jsonb
language sql stable security invoker
set search_path = public, pg_catalog
as $$
with bounds as (
  select min((invoice_datetime at time zone 'Africa/Lagos')::date) first_day,
         max((invoice_datetime at time zone 'Africa/Lagos')::date) last_day
  from sales
),
pr as (
  select greatest(coalesce(p_from, first_day), first_day) f,
         least(coalesce(p_to, last_day), last_day) t,
         first_day, last_day
  from bounds
),
-- bookkeeping items are not products
skip as (select pos_item_id id, item_name from items where item_name in ('Store Account Payment', 'Discount')),
prod as (select * from items where pos_item_id not in (select id from skip)),
r as (
  select x.* from receivings_import_staging x, pr
  where x.pos_item_id in (select pos_item_id from prod) and x.received_date <= pr.t
),
l as (
  select i.pos_sale_id, i.pos_item_id id, i.quantity q, i.unit_price p, i.total t, i.cost_price c,
         s.invoice_datetime ts, (s.invoice_datetime at time zone 'Africa/Lagos')::date d
  from sale_items i join sales s using (pos_sale_id), pr
  where i.pos_item_id in (select pos_item_id from prod)
    and (s.invoice_datetime at time zone 'Africa/Lagos')::date <= pr.t
),
-- lines inside the period, also costed at the latest receipt cost on or before the sale
lp as (
  select l.*, coalesce((select r.cost_price from r where r.pos_item_id = l.id and r.received_date <= l.d and r.qty_received > 0
                        order by r.received_date desc, r.source_row desc limit 1), l.c) rc
  from l, pr where l.d >= pr.f
),
sa as (
  select id, sum(t) rev, sum(q * c) cogs, sum(q * rc) cogs_rc, sum(q) units,
         count(distinct pos_sale_id) filter (where q > 0) invoices,
         (array_agg(p order by ts) filter (where q > 0))[1] sell_first,
         (array_agg(p order by ts desc) filter (where q > 0))[1] sell_last,
         min(p) filter (where q > 0) sell_min, max(p) filter (where q > 0) sell_max
  from lp group by id
),
rh as (
  select pos_item_id id, received_date d, source_row sr, cost_price c,
         lag(cost_price) over (partition by pos_item_id order by received_date, source_row) prev
  from r where qty_received > 0
),
ch as (
  select id, (array_agg(c order by d, sr))[1] cost_first, (array_agg(c order by d desc, sr desc))[1] cost_last,
         min(c) cost_min, max(c) cost_max, count(*) filter (where prev is not null and c <> prev) cost_changes, min(d) first_receipt
  from rh group by id
),
rd as (select pos_item_id id, received_date d, sum(qty_received) q from r group by 1, 2),
sd as (select id, d, sum(q) q from l group by 1, 2),
evd as (select id, d, sum(q) q from (select id, d, q from rd union all select id, d, -q from sd) e group by 1, 2),
cal as (
  select p.pos_item_id id, g::date d
  from prod p, pr, generate_series((select min(received_date) from receivings_import_staging)::timestamp, pr.t::timestamp, interval '1 day') g
),
dc as (select id, d, (array_agg(c order by sr desc))[1] c from rh group by 1, 2),
bal as (
  select cal.id, cal.d,
         sum(coalesce(evd.q, 0)) over w b, dc.c, count(dc.c) over w grp
  from cal
  left join evd on evd.id = cal.id and evd.d = cal.d
  left join dc on dc.id = cal.id and dc.d = cal.d
  window w as (partition by cal.id order by cal.d)
),
-- daily stock value: quantity (never below zero) x cost in force that day
dv as (select id, d, greatest(b, 0) * coalesce(max(c) over (partition by id, grp), 0) v, b from bal),
av as (select dv.id, sum(v) value_days, sum(v) filter (where d = pr.t) end_value from dv, pr where d >= pr.f group by dv.id),
-- FIFO matching of cumulative receipts to cumulative sales
ri as (select id, d, sum(q) over (partition by id order by d) hi, sum(q) over (partition by id order by d) - q lo from rd where q > 0),
si as (select id, d, sum(q) over (partition by id order by d) hi, sum(q) over (partition by id order by d) - q lo from sd where q > 0),
fifo as (
  select si.id, sum(least(si.hi, ri.hi) - greatest(si.lo, ri.lo)) fq,
         sum((least(si.hi, ri.hi) - greatest(si.lo, ri.lo)) * greatest(si.d - ri.d, 0)) fqd
  from si join ri on ri.id = si.id and ri.lo < si.hi and si.lo < ri.hi, pr
  where si.d >= pr.f group by si.id
),
fb as (select distinct on (id) id, d, hi batch from ri order by id, d),
ft as (
  select fb.id, fb.batch, min(si.d) - fb.d days
  from fb left join si on si.id = fb.id and si.hi >= fb.batch group by fb.id, fb.batch, fb.d
),
rt as (select id, sum(q) received from rd group by id),
base as (
  select p.pos_item_id id, trim(p.item_name) name, coalesce(p.category, 'UNCATEGORISED') category,
    coalesce(sa.rev, 0) revenue, coalesce(sa.cogs, 0) cogs, coalesce(sa.cogs_rc, 0) cogs_receipt,
    coalesce(sa.units, 0) units, coalesce(sa.invoices, 0) invoices, coalesce(rt.received, 0) received,
    coalesce(p.quantity, 0) stock, coalesce(p.quantity * p.cost_price, 0) stock_value,
    coalesce(av.value_days, 0) value_days, coalesce(av.end_value, 0) end_value,
    pr.t - greatest(pr.f, coalesce(ch.first_receipt, pr.f)) + 1 active_days,
    fifo.fqd / nullif(fifo.fq, 0) fifo_days, coalesce(fifo.fq, 0) fifo_qty, coalesce(fifo.fqd, 0) fifo_qty_days,
    ft.batch first_batch, ft.days first_batch_days, ch.first_receipt,
    ch.cost_first, ch.cost_last, ch.cost_min, ch.cost_max, coalesce(ch.cost_changes, 0) cost_changes,
    sa.sell_first, sa.sell_last, sa.sell_min, sa.sell_max
  from prod p cross join pr
  left join sa on sa.id = p.pos_item_id left join ch on ch.id = p.pos_item_id left join av on av.id = p.pos_item_id
  left join fifo on fifo.id = p.pos_item_id left join ft on ft.id = p.pos_item_id left join rt on rt.id = p.pos_item_id
  -- keep products that existed by the end of the period
  where coalesce(rt.received, 0) <> 0 or coalesce(sa.units, 0) <> 0
     or (ch.first_receipt is null and coalesce(p.quantity, 0) <> 0 and pr.t = pr.last_day)
),
months as (
  select to_char(d, 'YYYY-MM') m, count(distinct d) days,
         sum(v) / count(distinct d) avg_stock, sum(v) filter (where d = last_d) end_stock
  from (select dv.*, max(d) over (partition by date_trunc('month', d)) last_d from dv, pr where d >= pr.f) x
  group by 1
),
ms as (
  select to_char(d, 'YYYY-MM') m, sum(t) revenue, sum(q * c) cogs, sum(q * rc) cogs_receipt, sum(q) units,
         count(distinct pos_sale_id) invoices
  from lp group by 1
),
-- the first period month excludes opening stock (receipts dated before the first sale)
mr as (
  select to_char(received_date, 'YYYY-MM') m, sum(qty_received * cost_price) received_value
  from r, pr where received_date >= pr.f group by 1
)
select jsonb_build_object(
  'meta', (select jsonb_build_object('from', f, 'to', t, 'days', t - f + 1, 'first_day', first_day, 'last_day', last_day) from pr),
  'discounts', (select coalesce(sum(i.total), 0) from sale_items i join sales s using (pos_sale_id), pr
                where i.pos_item_id in (select id from skip where item_name = 'Discount')
                  and (s.invoice_datetime at time zone 'Africa/Lagos')::date between pr.f and pr.t),
  'quality', jsonb_build_object(
     'invoices_without_items', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(invoice_total), 0)) from sales s, pr
        where (s.invoice_datetime at time zone 'Africa/Lagos')::date between pr.f and pr.t
          and not exists (select 1 from sale_items i where i.pos_sale_id = s.pos_sale_id)),
     'excluded_account_payments', (select coalesce(sum(i.total), 0) from sale_items i join sales s using (pos_sale_id), pr
        where i.pos_item_id in (select id from skip where item_name = 'Store Account Payment')
          and (s.invoice_datetime at time zone 'Africa/Lagos')::date between pr.f and pr.t),
     'last_receipt_date', (select max(received_date) from receivings_import_staging)
  ),
  'monthly', (select coalesce(jsonb_agg(jsonb_build_object('month', months.m, 'days', months.days,
        'revenue', coalesce(ms.revenue, 0), 'cogs', coalesce(ms.cogs, 0), 'cogs_receipt', coalesce(ms.cogs_receipt, 0),
        'invoices', coalesce(ms.invoices, 0), 'received_value', coalesce(mr.received_value, 0),
        'avg_stock', months.avg_stock, 'end_stock', months.end_stock) order by months.m), '[]'::jsonb)
     from months left join ms using (m) left join mr using (m)),
  'products', (select coalesce(jsonb_agg(to_jsonb(base) order by base.id), '[]'::jsonb) from base)
);
$$;

revoke all on function public.fn_inventory_capital_report(date, date) from public, anon;
grant execute on function public.fn_inventory_capital_report(date, date) to authenticated, service_role;
