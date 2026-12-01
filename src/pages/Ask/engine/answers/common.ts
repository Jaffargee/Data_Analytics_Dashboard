import { addDays, formatDay } from '@/pages/TimeSeries/utils/series';
import type { Intent } from '../parse';
import type { Model, Sale } from '../model';
import { covered, eachDay, groupBy, pctChange, previousPeriod, rangeLabel, select, totals, type Filters, type Period, type Totals } from '../query';
import type { Answer, ChartSpec, Kpi } from '../types';
import { count, money, movement, pct, shortMoney } from '../text';

export interface Ctx { model: Model; intent: Intent }

export const scopeText = (intent: Intent) => (intent.filterText.length ? ` for ${intent.filterText.join(', ')}` : '');

export const emptyAnswer = (title: string, intent: Intent, reason: string, followups: string[] = []): Answer => ({
      title, understood: understood(intent), headline: reason, blocks: [], method: [], caveats: [], followups,
});

export function understood(intent: Intent): string[] {
      const out = [`Period: ${intent.period.label}${intent.periodStated ? '' : ' (assumed, since you did not give one)'}`];
      if (intent.filterText.length) out.push(`Limited to ${intent.filterText.join('; ')}`);
      return [...out, ...intent.notes];
}

export function kpis(now: Totals, was: Totals | null, withProfit = true): Kpi[] {
      const k = (label: string, value: string, a: number | null, b: number | null | undefined): Kpi => ({ label, value, change: b === undefined || b === null ? null : pctChange(a, b) });
      const items: Kpi[] = [
            k('Revenue', money(now.revenue), now.revenue, was?.revenue),
            k('Sales', count(now.sales), now.sales, was?.sales),
            k('Average sale', now.avgSale === null ? '—' : money(now.avgSale), now.avgSale, was?.avgSale),
      ];
      if (withProfit) {
            items.splice(1, 0, k('Gross profit', money(now.profit), now.profit, was?.profit));
            items.push({ label: 'Margin', value: pct(now.margin), change: now.margin !== null && was?.margin != null ? now.margin - was.margin : null, note: 'points' });
      }
      items.push(k('Items sold', count(now.units), now.units, was?.units));
      return items;
}

/** A line chart at a grain that suits the length of the period. */
export function trendChart(ctx: Ctx, period: Period, filters: Filters, metric: 'revenue' | 'profit' | 'units' | 'sales' = 'revenue'): ChartSpec {
      const sales = select(ctx.model, period, filters);
      const span = eachDay(period.from, period.to).length;
      const grain = span <= 62 ? 'day' : span <= 240 ? 'week' : 'month';
      const groups = groupBy(sales, grain, filters);
      const byKey = new Map(groups.map((g) => [g.key, g]));
      const keys = new Set<string>();
      const days = eachDay(period.from, period.to);
      const keyOf = (d: string) => grain === 'day' ? d : grain === 'month' ? d.slice(0, 7) : addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));
      for (const d of days) keys.add(keyOf(d));
      const ordered = [...keys];
      const value = (k: string) => { const g = byKey.get(k); return g ? (metric === 'sales' ? g.sales : g[metric]) : 0; };
      const label = (k: string) => grain === 'month' ? formatDay(`${k}-01`, { month: 'short', year: '2-digit' }) : formatDay(k, { day: 'numeric', month: 'short' });
      return {
            type: grain === 'day' && span <= 31 ? 'bar' : 'line', labels: ordered.map(label),
            series: [{ name: metric === 'revenue' ? 'Revenue' : metric === 'profit' ? 'Gross profit' : metric === 'units' ? 'Items sold' : 'Sales', data: ordered.map(value) }],
            kind: metric === 'revenue' || metric === 'profit' ? 'money' : 'count',
      };
}

export function periodPair(ctx: Ctx) {
      const { model, intent } = ctx;
      const prev = intent.versus ?? previousPeriod(intent.period);
      const comparable = covered(model, prev);
      return { prev, comparable };
}

export const partialNote = (model: Model, period: Period) =>
      period.to >= model.today ? `${formatDay(model.today)} is still in progress (data as of ${Math.floor(model.nowMinute / 60)}:${String(model.nowMinute % 60).padStart(2, '0')}), so figures that include it are partial.` : null;

export function headlineChange(label: string, now: number, was: number | null, prevLabel: string, formatter: (v: number) => string = money) {
      return `${label} was ${formatter(now)}, ${movement(was === null ? null : pctChange(now, was))}${was === null ? '' : ` against ${formatter(was)} in ${prevLabel}`}.`;
}

export const sharedCaveats = (model: Model, period: Period): string[] => {
      const out: string[] = [];
      const p = partialNote(model, period);
      if (p) out.push(p);
      if (period.from <= model.firstDay) out.push(`Your data starts on ${formatDay(model.firstDay)}, and that first day is partial.`);
      return out;
};

export { addDays, rangeLabel, shortMoney };

export const noSales = (model: Model, intent: Intent) =>
      `There are no matching sales in ${intent.period.label}.${intent.period.from > model.lastSaleDay ? ` Your sales data runs to ${formatDay(model.lastSaleDay)}, so nothing has been recorded for that period yet.` : ''}`;
