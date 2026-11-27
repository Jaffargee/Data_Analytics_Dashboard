create or replace function public.fn_product_relationships(
  p_from date default null,
  p_to date default null,
  p_basis text default 'invoice',          -- 'invoice' | 'customer_day'
  p_customer_category text default null,   -- RESELLER | RETAILER | END_USER | null (all)
  p_max_products int default null,         -- leave out baskets with more products than this
  p_min_count int default 3,               -- minimum times a group of 3 or 4 must occur
  p_shared_accounts int[] default array[22,23,24]  -- accounts used by many unrelated buyers
) returns jsonb
language sql
stable
security invoker
set search_path = public, pg_catalog
as $fn$
with params as (
  select
    coalesce(p_from, (select min((invoice_datetime at time zone 'Africa/Lagos')::date) from sales)) as d_from,
    coalesce(p_to,   (select max((invoice_datetime at time zone 'Africa/Lagos')::date) from sales)) as d_to,
    case when p_basis = 'customer_day' then 'customer_day' else 'invoice' end as basis,
    greatest(coalesce(p_min_count, 3), 2) as min_count
),
raw as (
  select
    case
      when pr.basis = 'customer_day' and s.pos_customer_id is not null
           and not (s.pos_customer_id = any (coalesce(p_shared_accounts, '{}'::int[])))
        then 'c' || s.pos_customer_id || ':' || (s.invoice_datetime at time zone 'Africa/Lagos')::date
      else 's' || s.pos_sale_id
    end as bk,
    case when s.pos_customer_id = any (coalesce(p_shared_accounts, '{}'::int[])) then null
         else s.pos_customer_id end as buyer,
    (s.invoice_datetime at time zone 'Africa/Lagos')::date as d,
    si.pos_item_id as pid,
    si.quantity as qty,
    si.total as amount,
    si.quantity * si.cost_price as cost
  from params pr
  join sales s
    on (s.invoice_datetime at time zone 'Africa/Lagos')::date between pr.d_from and pr.d_to
  join sale_items si on si.pos_sale_id = s.pos_sale_id
  join items it on it.pos_item_id = si.pos_item_id
  left join customers cu on cu.pos_customer_id = s.pos_customer_id
  where it.item_name not in ('Store Account Payment', 'Discount')
    and (p_customer_category is null or cu.category::text = p_customer_category)
),
lines_all as materialized (
  select bk, pid, min(buyer) as buyer, min(d) as d,
         sum(qty)::numeric as qty, sum(amount)::numeric as amount, sum(cost)::numeric as cost
  from raw
  group by bk, pid
  having sum(qty) > 0
),
sizes as (
  select bk, count(*) as size from lines_all group by bk
),
lines as materialized (
  select l.*, s.size
  from lines_all l
  join sizes s using (bk)
  where p_max_products is null or s.size <= p_max_products
),
tot as materialized (
  select count(distinct bk) as n,
         count(distinct bk) filter (where size > 1) as multi
  from lines
),
prod as materialized (
  select l.pid,
         count(*) as baskets,
         count(*) filter (where size > 1) as multi_baskets,
         count(distinct buyer) as buyers,
         sum(qty) as qty,
         sum(amount) as revenue,
         sum(cost) as cogs,
         percentile_cont(0.5) within group (order by qty) as typical_qty
  from lines l
  group by l.pid
),
-- every pair of products found in the same basket
pair_rows as materialized (
  select a.bk, a.pid as x, b.pid as y, a.buyer, a.d, a.qty as qx, b.qty as qy
  from lines a
  join lines b on b.bk = a.bk and b.pid > a.pid
),
pair_buyer as (
  select x, y, buyer, count(*) as c from pair_rows where buyer is not null group by x, y, buyer
),
pair_top as (
  select x, y, count(*) as buyers, max(c) as top_count from pair_buyer group by x, y
),
pairs as materialized (
  select r.x, r.y,
         count(*) as n,
         count(distinct to_char(r.d, 'YYYY-MM')) as months,
         count(*) filter (where r.d > pr.d_to - 60) as last60,
         percentile_cont(0.5) within group (order by r.qx) as qx,
         percentile_cont(0.5) within group (order by r.qy) as qy
  from pair_rows r cross join params pr
  group by r.x, r.y
),
-- groups of three: only built on pairs that are themselves frequent enough
tri_rows as materialized (
  select r.bk, r.x, r.y, l.pid as z, r.buyer, r.d
  from pairs p
  join pair_rows r on r.x = p.x and r.y = p.y
  join lines l on l.bk = r.bk and l.pid > r.y
  cross join params pr
  where p.n >= pr.min_count
),
tris as materialized (
  select t.x, t.y, t.z, count(*) as n,
         count(distinct to_char(t.d, 'YYYY-MM')) as months,
         count(*) filter (where t.d > pr.d_to - 60) as last60
  from tri_rows t cross join params pr
  group by t.x, t.y, t.z, pr.min_count
  having count(*) >= pr.min_count
),
tri_top as (
  select x, y, z, count(*) as buyers, max(c) as top_count
  from (select x, y, z, buyer, count(*) as c from tri_rows where buyer is not null group by x, y, z, buyer) q
  group by x, y, z
),
-- groups of four, built on frequent groups of three
quad_rows as materialized (
  select r.bk, r.x, r.y, r.z, l.pid as w, r.buyer, r.d
  from tris t
  join tri_rows r on r.x = t.x and r.y = t.y and r.z = t.z
  join lines l on l.bk = r.bk and l.pid > r.z
),
quads as materialized (
  select q.x, q.y, q.z, q.w, count(*) as n,
         count(distinct to_char(q.d, 'YYYY-MM')) as months,
         count(*) filter (where q.d > pr.d_to - 60) as last60
  from quad_rows q cross join params pr
  group by q.x, q.y, q.z, q.w, pr.min_count
  having count(*) >= pr.min_count
),
quad_top as (
  select x, y, z, w, count(*) as buyers, max(c) as top_count
  from (select x, y, z, w, buyer, count(*) as c from quad_rows where buyer is not null group by x, y, z, w, buyer) s
  group by x, y, z, w
),
-- for each group, and each product in it: how often were the OTHER products bought together?
combo_full as (
  select array[t.x, t.y, t.z] as ids, t.n, t.months, t.last60,
         coalesce(tt.buyers, 0) as buyers, coalesce(tt.top_count, 0) as top_count,
         array[p1.n, p2.n, p3.n] as rest
  from tris t
  join pairs p1 on p1.x = t.y and p1.y = t.z
  join pairs p2 on p2.x = t.x and p2.y = t.z
  join pairs p3 on p3.x = t.x and p3.y = t.y
  left join tri_top tt on tt.x = t.x and tt.y = t.y and tt.z = t.z
  union all
  select array[q.x, q.y, q.z, q.w], q.n, q.months, q.last60,
         coalesce(qt.buyers, 0), coalesce(qt.top_count, 0),
         array[t1.n, t2.n, t3.n, t4.n]
  from quads q
  join tris t1 on t1.x = q.y and t1.y = q.z and t1.z = q.w
  join tris t2 on t2.x = q.x and t2.y = q.z and t2.z = q.w
  join tris t3 on t3.x = q.x and t3.y = q.y and t3.z = q.w
  join tris t4 on t4.x = q.x and t4.y = q.y and t4.z = q.z
  left join quad_top qt on qt.x = q.x and qt.y = q.y and qt.z = q.z and qt.w = q.w
)
select jsonb_build_object(
  'meta', (
    select jsonb_build_object(
      'from', pr.d_from, 'to', pr.d_to, 'basis', pr.basis,
      'customer_category', p_customer_category, 'max_products', p_max_products,
      'min_count', pr.min_count, 'baskets', t.n, 'multi_baskets', t.multi,
      'excluded_large_baskets',
        case when p_max_products is null then 0 else (select count(*) from sizes where size > p_max_products) end
    )
    from params pr cross join tot t
  ),
  'products', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.pid, 'name', it.item_name, 'category', it.category,
      'baskets', p.baskets, 'multi_baskets', p.multi_baskets, 'buyers', p.buyers,
      'support', round(p.baskets::numeric / nullif(t.n, 0), 6),
      'qty', p.qty, 'revenue', round(p.revenue, 2),
      'avg_price', round(p.revenue / nullif(p.qty, 0), 2),
      'avg_cost', round(p.cogs / nullif(p.qty, 0), 2),
      'typical_qty', p.typical_qty,
      'stock', it.quantity
    ) order by p.baskets desc, p.pid)
    from prod p join items it on it.pos_item_id = p.pid cross join tot t
  ), '[]'::jsonb),
  'pairs', coalesce((
    select jsonb_agg(jsonb_build_object(
      'a', p.x, 'b', p.y, 'n', p.n,
      'support', round(p.n::numeric / t.n, 6),
      'conf_ab', round(p.n::numeric / pa.baskets, 4),
      'conf_ba', round(p.n::numeric / pb.baskets, 4),
      'lift', round((p.n::numeric * t.n) / (pa.baskets::numeric * pb.baskets), 3),
      'buyers', coalesce(pt.buyers, 0), 'top_count', coalesce(pt.top_count, 0),
      'months', p.months, 'last60', p.last60,
      'qty_a', p.qx, 'qty_b', p.qy
    ) order by p.n desc, p.x, p.y)
    from pairs p
    join prod pa on pa.pid = p.x
    join prod pb on pb.pid = p.y
    left join pair_top pt on pt.x = p.x and pt.y = p.y
    cross join tot t
  ), '[]'::jsonb),
  'groups', coalesce((
    select jsonb_agg(jsonb_build_object(
      'ids', to_jsonb(c.ids), 'n', c.n,
      'support', round(c.n::numeric / t.n, 6),
      'buyers', c.buyers, 'top_count', c.top_count, 'months', c.months, 'last60', c.last60,
      -- rules[i]: when all the other products are bought, the chance ids[i] is bought too
      'rules', (
        select jsonb_agg(jsonb_build_object(
          'then', u.id,
          'given_count', u.rest,
          'confidence', round(c.n::numeric / nullif(u.rest, 0), 4),
          'lift', round((c.n::numeric * t.n) / nullif(u.rest::numeric * pm.baskets, 0), 3)
        ) order by u.ord)
        from unnest(c.ids, c.rest) with ordinality u(id, rest, ord)
        join prod pm on pm.pid = u.id
      )
    ) order by c.n desc, c.ids)
    from combo_full c cross join tot t
  ), '[]'::jsonb)
);
$fn$;

revoke all on function public.fn_product_relationships(date, date, text, text, int, int, int[]) from public, anon;
grant execute on function public.fn_product_relationships(date, date, text, text, int, int, int[]) to authenticated, service_role;

comment on function public.fn_product_relationships(date, date, text, text, int, int, int[]) is
  'Products bought together (market basket analysis): pair and group counts, confidence, lift and buyer concentration.';
