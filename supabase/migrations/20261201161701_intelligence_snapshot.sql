-- Ask (search and analysis) page: one compact, read-only copy of the business data.
-- Rows are arrays (not objects) to keep the payload small. Column order is the contract
-- with src/pages/Ask/engine/model.ts. SECURITY INVOKER, no anon access.
create or replace function public.fn_intel_snapshot()
returns jsonb
language sql stable security invoker
set search_path = public, pg_catalog
as $$
select jsonb_build_object(
  'version', 1,
  'meta', jsonb_build_object(
    'generated_at', now(),
    'today', (now() at time zone 'Africa/Lagos')::date,
    'now_minute', (extract(hour from now() at time zone 'Africa/Lagos') * 60
                   + extract(minute from now() at time zone 'Africa/Lagos'))::int,
    'receipts_imported_at', (select max(imported_at) from receivings_import_staging)
  ),
  -- [sale_id, day, minute_of_day, customer_id, salesperson, total, comment, name_on_sale]
  'sales', (select coalesce(jsonb_agg(jsonb_build_array(
      s.pos_sale_id,
      (s.invoice_datetime at time zone 'Africa/Lagos')::date,
      (extract(hour from s.invoice_datetime at time zone 'Africa/Lagos') * 60
       + extract(minute from s.invoice_datetime at time zone 'Africa/Lagos'))::int,
      s.pos_customer_id, s.salesperson, s.invoice_total, nullif(trim(s.comment), ''),
      case when c.pos_customer_id is null then s.customer_name end
    ) order by s.invoice_datetime, s.pos_sale_id), '[]'::jsonb)
    from sales s left join customers c on c.pos_customer_id = s.pos_customer_id),
  -- [sale_id, item_id, quantity, total, gross_profit, unit_price, cost_price, line_name]
  'lines', (select coalesce(jsonb_agg(jsonb_build_array(
      si.pos_sale_id, si.pos_item_id, si.quantity, si.total, si.gross_profit,
      si.unit_price, si.cost_price,
      case when i.pos_item_id is null then trim(si.name) end
    ) order by si.pos_sale_id), '[]'::jsonb)
    from sale_items si left join items i on i.pos_item_id = si.pos_item_id),
  -- [sale_id, method, amount]
  'payments', (select coalesce(jsonb_agg(jsonb_build_array(x.pos_sale_id, x.method, x.amount)
      order by x.pos_sale_id, x.method), '[]'::jsonb)
    from (select p.pos_sale_id,
                 coalesce(a.bank_name, nullif(upper(trim(p.account)), ''), 'UNKNOWN') as method,
                 sum(p.amount) as amount
          from payments p left join accounts a on a.id = p.account_id
          group by 1, 2) x),
  -- [item_id, name, category, price_tier, stock, cost_price, selling_price, lifecycle, inactive]
  'items', (select coalesce(jsonb_agg(jsonb_build_array(
      pos_item_id, trim(item_name), category, price_tier, quantity, cost_price,
      selling_price, stock_lifecycle_status, coalesce(inactive, false)
    ) order by pos_item_id), '[]'::jsonb) from items),
  -- [customer_id, name, category, status_level]. No contact details or account numbers.
  'customers', (select coalesce(jsonb_agg(jsonb_build_array(
      pos_customer_id, trim(customer_name), category, status_level
    ) order by pos_customer_id), '[]'::jsonb)
    from customers where pos_customer_id is not null),
  -- [item_id, date, quantity, cost_price, line_total, supplier, type, receipt_id]
  'receipts', (select coalesce(jsonb_agg(jsonb_build_array(
      pos_item_id, received_date, qty_received, cost_price, line_total,
      nullif(trim(regexp_replace(coalesce(supplier_name, ''), '\(\s*\)', '', 'g')), ''),
      receive_type, receiving_id
    ) order by received_date, source_row), '[]'::jsonb) from receivings_import_staging),
  'clearance_item_ids', (select coalesce(jsonb_agg(distinct u.id), '[]'::jsonb)
    from stock_clearance_items sc cross join lateral unnest(sc.pos_item_ids) as u(id))
);
$$;

revoke all on function public.fn_intel_snapshot() from public, anon;
grant execute on function public.fn_intel_snapshot() to authenticated, service_role;
