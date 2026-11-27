-- The CTE row estimates push Postgres into nested loops (~60s). Hash joins take ~2s.
alter function public.fn_product_relationships(date, date, text, text, int, int, int[]) set enable_nestloop = off;
