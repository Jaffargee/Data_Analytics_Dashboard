// Pure time-series maths for the Time Series page. No React, no Supabase.
// All dates are 'YYYY-MM-DD' business dates (Africa/Lagos); date arithmetic is
// done in UTC so the viewer's own timezone can never shift a day.

export type Grain = 'day' | 'week' | 'month';

/** One trading day as returned by kpi_timeseries(..., 'day'). */
export interface DayRow {
      period: string;
      sales_count: number;
      revenue: number;
      cogs: number;
      gross_profit: number;
      units_sold: number;
}

export type Totals = Omit<DayRow, 'period'>;

export interface Bucket extends Totals {
      /** First calendar day of the day / week (Monday) / month. */
      key: string;
      end: string;
      tradingDays: number;
      /** The data starts or stops inside this period, so its total is not comparable. */
      partial: boolean;
}

export type MetricKey = 'revenue' | 'gross_profit' | 'cogs' | 'margin' | 'sales_count' | 'units_sold';
export type MetricKind = 'money' | 'count' | 'percent';

export const METRICS: Record<MetricKey, { label: string; kind: MetricKind; get: (t: Totals) => number | null }> = {
      revenue: { label: 'Revenue', kind: 'money', get: (t) => t.revenue },
      gross_profit: { label: 'Gross profit', kind: 'money', get: (t) => t.gross_profit },
      cogs: { label: 'COGS', kind: 'money', get: (t) => t.cogs },
      margin: { label: 'Margin %', kind: 'percent', get: (t) => (t.revenue ? (t.gross_profit / t.revenue) * 100 : null) },
      sales_count: { label: 'Transactions', kind: 'count', get: (t) => t.sales_count },
      units_sold: { label: 'Items sold', kind: 'count', get: (t) => t.units_sold },
};

const toDate = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const toYmd = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(ymd: string, days: number): string {
      const d = toDate(ymd);
      d.setUTCDate(d.getUTCDate() + days);
      return toYmd(d);
}

export function formatDay(ymd: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
      return toDate(ymd).toLocaleDateString('en-NG', { ...options, timeZone: 'UTC' });
}

export function periodBounds(ymd: string, grain: Grain): { start: string; end: string } {
      if (grain === 'day') return { start: ymd, end: ymd };
      const d = toDate(ymd);
      if (grain === 'week') {
            const start = addDays(ymd, -((d.getUTCDay() + 6) % 7));
            return { start, end: addDays(start, 6) };
      }
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      return { start: toYmd(new Date(Date.UTC(y, m, 1))), end: toYmd(new Date(Date.UTC(y, m + 1, 0))) };
}

export function periodLabel(bucket: Pick<Bucket, 'key'>, grain: Grain): string {
      if (grain === 'month') return formatDay(bucket.key, { month: 'short', year: 'numeric' });
      const label = formatDay(bucket.key, { day: 'numeric', month: 'short', year: '2-digit' });
      return grain === 'week' ? `Wk ${label}` : label;
}

export function sumTotals(rows: Totals[]): Totals {
      const out: Totals = { revenue: 0, cogs: 0, gross_profit: 0, sales_count: 0, units_sold: 0 };
      for (const row of rows) {
            out.revenue += row.revenue;
            out.cogs += row.cogs;
            out.gross_profit += row.gross_profit;
            out.sales_count += row.sales_count;
            out.units_sold += row.units_sold;
      }
      return out;
}

/** Group ascending trading days into day / week / month buckets. */
export function aggregate(days: DayRow[], grain: Grain): Bucket[] {
      if (!days.length) return [];
      const first = days[0].period;
      const last = days[days.length - 1].period;
      const groups = new Map<string, { end: string; rows: DayRow[] }>();
      for (const day of days) {
            const { start, end } = periodBounds(day.period, grain);
            const group = groups.get(start) ?? { end, rows: [] };
            group.rows.push(day);
            groups.set(start, group);
      }
      return Array.from(groups, ([key, { end, rows }]) => ({
            key,
            end,
            tradingDays: rows.length,
            partial: key < first || end > last,
            ...sumTotals(rows),
      }));
}

/** Percent change against |previous|; null when there is nothing to compare with. */
export function pctChange(current: number | null, previous: number | null): number | null {
      if (current === null || previous === null || previous === 0) return null;
      return ((current - previous) / Math.abs(previous)) * 100;
}

export const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export function median(values: number[]): number | null {
      if (!values.length) return null;
      const sorted = [...values].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Sample standard deviation. */
export function stdDev(values: number[]): number | null {
      if (values.length < 2) return null;
      const m = mean(values)!;
      return Math.sqrt(values.reduce((a, v) => a + (v - m) ** 2, 0) / (values.length - 1));
}

export interface SeriesPoint {
      bucket: Bucket;
      value: number | null;
      /** vs the previous period. Percent, or percentage points for Margin %. */
      change: number | null;
      movingAvg: number | null;
      /** Standard deviations from the trailing window; null without enough history. */
      zScore: number | null;
      isAnomaly: boolean;
}

export const ANOMALY_RULES: Record<Grain, { window: number; minHistory: number }> = {
      day: { window: 28, minHistory: 14 },
      week: { window: 8, minHistory: 6 },
      month: { window: 6, minHistory: 6 },
};
export const ANOMALY_THRESHOLD = 2;

/**
 * Build over the FULL history, then slice to the visible range, so the first
 * visible point still has a previous period, a moving average and a z-score.
 * Partial periods get no change or anomaly flag and never feed an average.
 */
export function buildSeries(buckets: Bucket[], metric: MetricKey, grain: Grain, maWindow: number): SeriesPoint[] {
      const { get, kind } = METRICS[metric];
      const { window, minHistory } = ANOMALY_RULES[grain];
      const complete: number[] = []; // earlier complete-period values, oldest first
      let previous: number | null = null;

      return buckets.map((bucket) => {
            const value = get(bucket);
            let change: number | null = null;
            let zScore: number | null = null;
            let movingAvg: number | null = null;
            const usable = !bucket.partial && value !== null;

            if (!bucket.partial && value !== null) {
                  change = kind === 'percent'
                        ? (previous === null ? null : value - previous)
                        : pctChange(value, previous);

                  const history = complete.slice(-window);
                  const sd = stdDev(history);
                  if (history.length >= minHistory && sd) zScore = (value - mean(history)!) / sd;

                  complete.push(value);
                  if (maWindow > 1 && complete.length >= maWindow) movingAvg = mean(complete.slice(-maWindow));
            }
            previous = usable ? value : null;

            return { bucket, value, change, movingAvg, zScore, isAnomaly: zScore !== null && Math.abs(zScore) >= ANOMALY_THRESHOLD };
      });
}

export interface ChangeStats {
      count: number;
      mean: number | null;
      median: number | null;
      volatility: number | null;
      best: SeriesPoint | null;
      worst: SeriesPoint | null;
      up: number;
      down: number;
      aboveMean: number;
      belowMean: number;
      /** Average of the changes above / below the mean. */
      upperClusterMean: number | null;
      lowerClusterMean: number | null;
}

export function analyzeChanges(points: SeriesPoint[]): ChangeStats {
      const withChange = points.filter((p) => p.change !== null);
      const values = withChange.map((p) => p.change!);
      const avg = mean(values);
      const above = avg === null ? [] : values.filter((v) => v > avg);
      const below = avg === null ? [] : values.filter((v) => v < avg);
      const pick = (better: (a: number, b: number) => boolean) =>
            withChange.reduce<SeriesPoint | null>((top, p) => (!top || better(p.change!, top.change!) ? p : top), null);

      return {
            count: values.length,
            mean: avg,
            median: median(values),
            volatility: stdDev(values),
            best: pick((a, b) => a > b),
            worst: pick((a, b) => a < b),
            up: values.filter((v) => v > 0).length,
            down: values.filter((v) => v < 0).length,
            aboveMean: above.length,
            belowMean: below.length,
            upperClusterMean: mean(above),
            lowerClusterMean: mean(below),
      };
}

export interface WeekdayRow {
      label: string;
      days: number;
      average: number | null;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Average of the metric per trading day, by weekday. */
export function weekdayPattern(days: DayRow[], metric: MetricKey): WeekdayRow[] {
      const { get } = METRICS[metric];
      return WEEKDAY_LABELS.map((label, index) => {
            const rows = days.filter((d) => (toDate(d.period).getUTCDay() + 6) % 7 === index);
            // Margin is revenue-weighted; everything else is a plain per-day average.
            const average = metric === 'margin' ? get(sumTotals(rows)) : mean(rows.map((r) => get(r)!));
            return { label, days: rows.length, average };
      });
}

export function toCsv(points: SeriesPoint[], metric: MetricKey, grain: Grain): string {
      const cell = (v: number | null) => (v === null ? '' : String(Math.round(v * 100) / 100));
      const header = [
            'period_start', 'period_end', 'grain', 'trading_days', 'partial',
            'revenue', 'cogs', 'gross_profit', 'margin_pct', 'transactions', 'items_sold',
            `${metric}_change_${METRICS[metric].kind === 'percent' ? 'points' : 'pct'}`, `${metric}_moving_avg`, `${metric}_z_score`,
      ];
      const lines = points.map(({ bucket: b, change, movingAvg, zScore }) => [
            b.key, b.end, grain, b.tradingDays, b.partial,
            cell(b.revenue), cell(b.cogs), cell(b.gross_profit), cell(METRICS.margin.get(b)), b.sales_count, cell(b.units_sold),
            cell(change), cell(movingAvg), cell(zScore),
      ].join(','));
      return [header.join(','), ...lines].join('\n');
}
