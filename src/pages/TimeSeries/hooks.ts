import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/services/supabase';
import type { DayRow } from './utils/series';

const STALE = 5 * 60 * 1000;
const HISTORY_FROM = '2000-01-01';
const PAGE = 1000; // PostgREST's default row cap

export interface HourRow {
      bucket: number;
      label: string;
      sales_count: number;
      revenue: number;
}

export interface ProductDayRow {
      pos_item_id: number;
      item_name: string;
      product_revenue: number;
      product_units_sold: number;
      product_gross_profit: number;
      product_margin_pct: number | null;
}

/** Every trading day, oldest first. Weeks, months and all maths are derived from this. */
export function useDailySeries() {
      return useQuery({
            queryKey: ['time-series', 'daily'],
            queryFn: async () => {
                  const rows: DayRow[] = [];
                  // A day of slack so "today" in Lagos is always included.
                  const to = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
                  for (let offset = 0; ; offset += PAGE) {
                        const { data, error } = await supabase
                              .rpc('kpi_timeseries', { p_from: HISTORY_FROM, p_to: to, p_grain: 'day' })
                              .range(offset, offset + PAGE - 1);
                        if (error) throw error;
                        const page = (data ?? []) as DayRow[];
                        rows.push(...page.map((r) => ({
                              period: r.period,
                              sales_count: Number(r.sales_count),
                              revenue: Number(r.revenue),
                              cogs: Number(r.cogs),
                              gross_profit: Number(r.gross_profit),
                              units_sold: Number(r.units_sold),
                        })));
                        if (page.length < PAGE) return rows;
                  }
            },
            staleTime: STALE,
            retry: 1,
      });
}

/** Hourly pattern and top products for one day. */
export function useDayDetail(day: string) {
      return useQuery({
            queryKey: ['time-series', 'day', day],
            queryFn: async () => {
                  const range = { p_from: day, p_to: day };
                  const [pattern, products] = await Promise.all([
                        supabase.rpc('kpi_sales_pattern', range),
                        supabase.rpc('kpi_products', range).order('product_revenue', { ascending: false }).limit(8),
                  ]);
                  if (pattern.error) throw pattern.error;
                  if (products.error) throw products.error;
                  return {
                        hours: ((pattern.data ?? []) as (HourRow & { dimension: string })[])
                              .filter((r) => r.dimension === 'hour')
                              .sort((a, b) => a.bucket - b.bucket),
                        products: (products.data ?? []) as ProductDayRow[],
                  };
            },
            enabled: Boolean(day),
            staleTime: STALE,
            retry: 1,
      });
}
