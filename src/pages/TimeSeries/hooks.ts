import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/services/supabase';
import type { DayRow } from './utils/series';
import type { Sale } from './utils/day';
import { BASELINE_DAYS, type Baseline, type DayFeatures } from './utils/drivers';

const STALE = 5 * 60 * 1000;
const HISTORY_FROM = '2000-01-01';
const PAGE = 1000; // PostgREST's default row cap

/** A day of slack so "today" in Lagos is always included. */
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
      const { data, error } = await supabase.rpc(name, args);
      if (error) throw error;
      return data as T;
}

/** Every trading day, oldest first. Weeks, months and all maths are derived from this. */
export function useDailySeries() {
      return useQuery({
            queryKey: ['time-series', 'daily'],
            queryFn: async () => {
                  const rows: DayRow[] = [];
                  for (let offset = 0; ; offset += PAGE) {
                        const { data, error } = await supabase
                              .rpc('kpi_timeseries', { p_from: HISTORY_FROM, p_to: tomorrow(), p_grain: 'day' })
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

/** Every sale of one day with its payments and line items. */
export function useDayTransactions(day: string) {
      return useQuery({
            queryKey: ['time-series', 'transactions', day],
            queryFn: () => rpc<Sale[]>('fn_day_transactions', { p_day: day }),
            staleTime: STALE,
            retry: 1,
      });
}

export function useDriverFeatures() {
      return useQuery({
            queryKey: ['time-series', 'features'],
            queryFn: () => rpc<DayFeatures[]>('fn_daily_driver_features', { p_from: HISTORY_FROM, p_to: tomorrow() }),
            staleTime: STALE,
            retry: 1,
      });
}

export function useDayBaseline(day: string) {
      return useQuery({
            queryKey: ['time-series', 'baseline', day],
            queryFn: () => rpc<Baseline>('fn_day_baseline', { p_day: day, p_trading_days: BASELINE_DAYS }),
            staleTime: STALE,
            retry: 1,
      });
}
