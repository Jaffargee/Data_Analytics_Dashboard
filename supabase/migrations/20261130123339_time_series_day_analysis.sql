-- Time Series page: day tabs (sales, products, customers, drivers, price tiers, correlations).
-- Read-only functions. SECURITY INVOKER, no anon access.

create or replace function public.fn_day_transactions(p_day date)
returns jsonb
language sql stable security invoker
set search_path = public, pg_catalog
as $$
with d as (
  select s.* from sales s
  where (s.invoice_datetime at time zone 'Africa/Lagos')::date = p_day
),
pay as (
  select pos_sale_id, jsonb_object_agg(method, amount) as payments
  from (
    select p.pos_sale_id, coalesce(a.bank_name, upper(trim(p.account)), 'UNKNOWN') as method, sum(p.amount) as amount
    from payments p
    join d using (pos_sale_id)
    left join accounts a on a.id = p.account_id
    group by 1, 2
  ) x
  group by pos_sale_id
),
li as (
  select si.pos_sale_id, jsonb_agg(jsonb_build_object(
           'item_id', si.pos_item_id,
           'name', trim(si.name),
           'category', i.category,
           'tier', i.price_tier,
           'qty', si.quantity,
           'total', si.total,
           'profit', si.gross_profit
         ) order by si.total desc) as lines
  from sale_items si
  join d using (pos_sale_id)
  left join items i on i.pos_item_id = si.pos_item_id
  group by si.pos_sale_id
),
first_buy as (
  select s.pos_customer_id, min((s.invoice_datetime at time zone 'Africa/Lagos')::date) as first_day
  from sales s
  where s.pos_customer_id in (select pos_customer_id from d)
  group by 1
)
select coalesce(jsonb_agg(jsonb_build_object(
         'sale_id', d.pos_sale_id,
         'time', to_char(d.invoice_datetime at time zone 'Africa/Lagos', 'HH24:MI'),
         'customer_id', d.pos_customer_id,
         'customer', coalesce(nullif(trim(c.customer_name), ''), d.customer_name),
         'customer_type', c.category,
         'first_day', f.first_day,
         'salesperson', d.salesperson,
         'comment', d.comment,
         'total', d.invoice_total,
         'payments', coalesce(pay.payments, '{}'::jsonb),
         'lines', coalesce(li.lines, '[]'::jsonb)
       ) order by d.invoice_datetime, d.pos_sale_id), '[]'::jsonb)
from d
left join customers c on c.pos_customer_id = d.pos_customer_id
left join first_buy f on f.pos_customer_id = d.pos_customer_id
left join pay on pay.pos_sale_id = d.pos_sale_id
left join li on li.pos_sale_id = d.pos_sale_id;
$$;

create or replace function public.fn_daily_driver_features(p_from date, p_to date)
returns jsonb
language sql stable security invoker
set search_path = public, pg_catalog
as $$
with s as (
  select pos_sale_id, pos_customer_id, invoice_total,
         (invoice_datetime at time zone 'Africa/Lagos')::date as d
  from sales
),
r as (select * from s where d between p_from and p_to),
first_buy as (select pos_customer_id, min(d) as first_day from s group by 1),
head as (
  select r.d, count(*) as sales_count, sum(r.invoice_total) as revenue,
         max(r.invoice_total) as largest_sale,
         count(distinct r.pos_customer_id) filter (where r.pos_customer_id not in (22, 23, 24)) as named_customers,
         count(distinct r.pos_customer_id) filter (where r.pos_customer_id not in (22, 23, 24) and f.first_day = r.d) as new_customers,
         coalesce(sum(r.invoice_total) filter (where r.pos_customer_id in (22, 23, 24)), 0) as catch_all_revenue
  from r left join first_buy f using (pos_customer_id)
  group by r.d
),
l as (
  select r.d, si.quantity as q, si.total as t, si.gross_profit as gp,
         trim(si.name) in ('Discount', 'Store Account Payment') as is_adjustment,
         coalesce(i.price_tier, 'UNTIERED') as tier
  from sale_items si
  join r using (pos_sale_id)
  left join items i on i.pos_item_id = si.pos_item_id
),
body as (
  select d,
         sum(gp) as gross_profit,
         coalesce(sum(q) filter (where not is_adjustment and q > 0), 0) as units,
         coalesce(-sum(q) filter (where not is_adjustment and q < 0), 0) as returned_units,
         coalesce(sum(t) filter (where not is_adjustment), 0) as product_revenue,
         coalesce(-sum(t) filter (where is_adjustment and t < 0), 0) as discount_lines
  from l group by d
),
tiers as (
  select d, jsonb_object_agg(tier, jsonb_build_object('revenue', revenue, 'units', units, 'profit', profit)) as tiers
  from (
    select d, tier, sum(t) as revenue, coalesce(sum(q) filter (where q > 0), 0) as units, sum(gp) as profit
    from l where not is_adjustment group by d, tier
  ) x
  group by d
),
pay as (
  select d, jsonb_object_agg(method, amount) as payments
  from (
    select r.d, coalesce(a.bank_name, upper(trim(p.account)), 'UNKNOWN') as method, sum(p.amount) as amount
    from payments p
    join r using (pos_sale_id)
    left join accounts a on a.id = p.account_id
    group by 1, 2
  ) x
  group by d
)
select coalesce(jsonb_agg(jsonb_build_object(
         'day', head.d,
         'sales_count', head.sales_count,
         'revenue', head.revenue,
         'largest_sale', head.largest_sale,
         'named_customers', head.named_customers,
         'new_customers', head.new_customers,
         'catch_all_revenue', head.catch_all_revenue,
         'gross_profit', coalesce(body.gross_profit, 0),
         'units', coalesce(body.units, 0),
         'returned_units', coalesce(body.returned_units, 0),
         'product_revenue', coalesce(body.product_revenue, 0),
         'discount_lines', coalesce(body.discount_lines, 0),
         'tiers', coalesce(tiers.tiers, '{}'::jsonb),
         'payments', coalesce(pay.payments, '{}'::jsonb)
       ) order by head.d), '[]'::jsonb)
from head
left join body using (d)
left join tiers using (d)
left join pay using (d);
$$;

create or replace function public.fn_day_baseline(p_day date, p_trading_days int default 28)
returns jsonb
language sql stable security invoker
set search_path = public, pg_catalog
as $$
with s as (
  select pos_sale_id, pos_customer_id, customer_name, invoice_total,
         (invoice_datetime at time zone 'Africa/Lagos')::date as d
  from sales
),
days as (
  select distinct d from s where d < p_day
  order by d desc
  limit greatest(p_trading_days, 1)
),
b as (select s.* from s join days using (d)),
prod as (
  select si.pos_item_id as item_id, max(trim(si.name)) as name, sum(si.total) as revenue,
         coalesce(sum(si.quantity) filter (where si.quantity > 0), 0) as units
  from sale_items si
  join b using (pos_sale_id)
  where trim(si.name) not in ('Discount', 'Store Account Payment')
  group by 1
),
cust as (
  select b.pos_customer_id as customer_id,
         max(coalesce(nullif(trim(c.customer_name), ''), b.customer_name)) as name,
         sum(b.invoice_total) as revenue, count(*) as sales_count
  from b left join customers c on c.pos_customer_id = b.pos_customer_id
  group by 1
)
select jsonb_build_object(
  'days', (select count(*) from days),
  'from', (select min(d) from days),
  'to', (select max(d) from days),
  'products', (select coalesce(jsonb_agg(to_jsonb(prod)), '[]'::jsonb) from prod),
  'customers', (select coalesce(jsonb_agg(to_jsonb(cust)), '[]'::jsonb) from cust)
);
$$;

revoke all on function public.fn_day_transactions(date) from public, anon;
revoke all on function public.fn_daily_driver_features(date, date) from public, anon;
revoke all on function public.fn_day_baseline(date, int) from public, anon;
grant execute on function public.fn_day_transactions(date) to authenticated, service_role;
grant execute on function public.fn_daily_driver_features(date, date) to authenticated, service_role;
grant execute on function public.fn_day_baseline(date, int) to authenticated, service_role;
