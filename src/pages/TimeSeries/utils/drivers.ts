// "What drove this day?" Compares one day with the trading days before it.
import { mean, median, stdDev } from './series';
import { CATCH_ALL_IDS, TIERS, type Sale, customerStats, productStats } from './day';

export interface TierFigures { revenue: number; units: number; profit: number }

/** One trading day, from fn_daily_driver_features. */
export interface DayFeatures {
      day: string;
      sales_count: number;
      revenue: number;
      largest_sale: number;
      named_customers: number;
      new_customers: number;
      catch_all_revenue: number;
      gross_profit: number;
      units: number;
      returned_units: number;
      product_revenue: number;
      discount_lines: number;
      tiers: Record<string, TierFigures>;
      payments: Record<string, number>;
}

export interface Baseline {
      days: number;
      from: string | null;
      to: string | null;
      products: { item_id: number; name: string; revenue: number; units: number }[];
      customers: { customer_id: number; name: string; revenue: number; sales_count: number }[];
}

export const BASELINE_DAYS = 28;
export const MIN_BASELINE_DAYS = 7;

const avg = (rows: DayFeatures[], get: (r: DayFeatures) => number) => mean(rows.map(get)) ?? 0;
const ratio = (a: number, b: number) => (b ? a / b : null);

/**
 * Revenue = sales × items per sale × revenue per item. A log-mean (LMDI) split
 * gives each factor a naira amount, and the three add up to the change exactly.
 */
export function revenueDecomposition(day: DayFeatures, base: DayFeatures[]) {
      const now = { revenue: day.revenue, sales: day.sales_count, units: day.units };
      const was = { revenue: avg(base, (r) => r.revenue), sales: avg(base, (r) => r.sales_count), units: avg(base, (r) => r.units) };
      if ([...Object.values(now), ...Object.values(was)].some((v) => v <= 0)) return null;

      const change = now.revenue - was.revenue;
      const logMean = Math.abs(change) < 1e-9 ? now.revenue : change / Math.log(now.revenue / was.revenue);
      const factor = (label: string, kind: 'count' | 'money', today: number, typical: number) =>
            ({ label, kind, today, typical, effect: logMean * Math.log(today / typical) });

      return {
            change,
            typicalRevenue: was.revenue,
            factors: [
                  factor('Number of sales', 'count', now.sales, was.sales),
                  factor('Items per sale', 'count', now.units / now.sales, was.units / was.sales),
                  factor('Revenue per item', 'money', now.revenue / now.units, was.revenue / was.units),
            ],
      };
}

/** Gross profit change = effect of revenue (at the usual margin) + effect of the margin rate. */
export function profitDecomposition(day: DayFeatures, base: DayFeatures[]) {
      const revenue = avg(base, (r) => r.revenue);
      const profit = avg(base, (r) => r.gross_profit);
      if (!revenue || !day.revenue) return null;
      const usualMargin = profit / revenue;
      return {
            change: day.gross_profit - profit,
            fromRevenue: (day.revenue - revenue) * usualMargin,
            fromMargin: (day.gross_profit / day.revenue - usualMargin) * day.revenue,
      };
}

export interface Mover { name: string; today: number; typical: number; change: number; note?: string }

function movers(today: Map<number | string, { name: string; value: number; note?: string }>,
      base: Map<number | string, { name: string; value: number; note?: string }>, days: number): Mover[] {
      const keys = new Set([...today.keys(), ...base.keys()]);
      return [...keys].map((key) => {
            const now = today.get(key)?.value ?? 0;
            const typical = (base.get(key)?.value ?? 0) / days;
            const meta = today.get(key) ?? base.get(key)!;
            return { name: meta.name, note: meta.note, today: now, typical, change: now - typical };
      }).sort((a, b) => b.change - a.change);
}

export function productMovers(sales: Sale[], baseline: Baseline) {
      return movers(
            new Map(productStats(sales).map((p) => [p.id, { name: p.name, value: p.revenue }])),
            new Map(baseline.products.map((p) => [p.item_id, { name: p.name, value: p.revenue }])),
            baseline.days,
      );
}

export function customerMovers(sales: Sale[], baseline: Baseline, day: string) {
      const note = (id: number) => (CATCH_ALL_IDS.has(id) ? 'catch-all account' : undefined);
      return movers(
            new Map(customerStats(sales, day).map((c) => [c.id, { name: c.name, value: c.revenue, note: note(c.id) }])),
            new Map(baseline.customers.map((c) => [c.customer_id, { name: c.name, value: c.revenue, note: note(c.customer_id) }])),
            baseline.days,
      );
}

/** Where the day sits against each earlier day: value, typical (median) and percentile. */
export function dayProfile(day: DayFeatures, base: DayFeatures[]) {
      const rows: { label: string; kind: 'money' | 'count' | 'percent'; get: (r: DayFeatures) => number | null }[] = [
            { label: 'Revenue', kind: 'money', get: (r) => r.revenue },
            { label: 'Number of sales', kind: 'count', get: (r) => r.sales_count },
            { label: 'Average sale', kind: 'money', get: (r) => ratio(r.revenue, r.sales_count) },
            { label: 'Items per sale', kind: 'count', get: (r) => ratio(r.units, r.sales_count) },
            { label: 'Revenue per item', kind: 'money', get: (r) => ratio(r.revenue, r.units) },
            { label: 'Margin', kind: 'percent', get: (r) => { const m = ratio(r.gross_profit, r.revenue); return m === null ? null : m * 100; } },
            { label: 'Named customers', kind: 'count', get: (r) => r.named_customers },
            { label: 'Largest sale, share of day', kind: 'percent', get: (r) => { const s = ratio(r.largest_sale, r.revenue); return s === null ? null : s * 100; } },
      ];
      return rows.map(({ label, kind, get }) => {
            const value = get(day);
            const history = base.map(get).filter((v): v is number => v !== null);
            const sd = stdDev(history);
            return {
                  label, kind, value,
                  typical: median(history),
                  percentile: value === null || !history.length
                        ? null
                        : ((history.filter((v) => v < value).length + history.filter((v) => v === value).length / 2) / history.length) * 100,
                  zScore: value === null || !sd ? null : (value - mean(history)!) / sd,
            };
      });
}

export function concentration(sales: Sale[], day: string) {
      const total = sales.reduce((a, s) => a + s.total, 0);
      if (!total) return null;
      const top = (values: number[], n: number) => (values.slice(0, n).reduce((a, b) => a + b, 0) / total) * 100;
      const sizes = sales.map((s) => s.total).sort((a, b) => b - a);
      return {
            largestSale: top(sizes, 1),
            topTenthSales: top(sizes, Math.max(1, Math.ceil(sizes.length / 10))),
            topTenthCount: Math.max(1, Math.ceil(sizes.length / 10)),
            topThreeCustomers: top(customerStats(sales, day).map((c) => c.revenue), 3),
            topFiveProducts: top(productStats(sales).map((p) => p.revenue), 5),
            withoutLargest: total - sizes[0],
      };
}

export function tierBreakdown(day: DayFeatures, base: DayFeatures[]) {
      const get = (r: DayFeatures, tier: string): TierFigures => r.tiers[tier] ?? { revenue: 0, units: 0, profit: 0 };
      const dayTotal = Object.values(day.tiers).reduce((a, t) => a + t.revenue, 0);
      const baseTotal = base.reduce((a, r) => a + Object.values(r.tiers).reduce((b, t) => b + t.revenue, 0), 0);
      const rows = TIERS.map((tier) => {
            const now = get(day, tier);
            const typical = base.length ? avg(base, (r) => get(r, tier).revenue) : null;
            return {
                  tier, ...now,
                  margin: now.revenue ? (now.profit / now.revenue) * 100 : null,
                  share: dayTotal ? (now.revenue / dayTotal) * 100 : null,
                  usualShare: baseTotal ? (base.reduce((a, r) => a + get(r, tier).revenue, 0) / baseTotal) * 100 : null,
                  typical,
                  change: typical === null ? null : now.revenue - typical,
            };
      });
      return rows.filter((r) => r.revenue !== 0 || r.units !== 0 || (r.typical ?? 0) !== 0);
}
