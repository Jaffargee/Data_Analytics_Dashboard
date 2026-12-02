import { groupBy, select, WEEKDAY_NAMES } from '../query';
import type { Answer } from '../types';
import { money, pct, count } from '../text';
import { emptyAnswer, scopeText, sharedCaveats, understood, type Ctx, noSales } from './common';

export function timing(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const sales = select(model, intent.period, intent.filters);
      if (!sales.length) return emptyAnswer('Timing', intent, noSales(model, intent));
      // Weekday totals are averaged per occurrence of that weekday, so a period with five Fridays is not misread.
      const dayCount = new Map<number, Set<string>>();
      for (const s of sales) { (dayCount.get(s.weekday) ?? dayCount.set(s.weekday, new Set()).get(s.weekday)!).add(s.day); }
      const wd = groupBy(sales, 'weekday', intent.filters).map((g) => ({ ...g, perDay: g.revenue / Math.max(1, dayCount.get(Number(g.key))?.size ?? 1), days: dayCount.get(Number(g.key))?.size ?? 0 })).sort((a, b) => Number(a.key) - Number(b.key));
      const hr = groupBy(sales, 'hour', intent.filters).sort((a, b) => a.key.localeCompare(b.key));
      const best = [...wd].sort((a, b) => b.perDay - a.perDay)[0];
      const worst = [...wd].filter((d) => d.days >= 3).sort((a, b) => a.perDay - b.perDay)[0];
      const peak = [...hr].sort((a, b) => b.revenue - a.revenue)[0];
      const total = hr.reduce((a, g) => a + g.revenue, 0);
      return {
            title: `When sales happen${scopeText(intent)}`,
            understood: understood(intent),
            headline: `${WEEKDAY_NAMES[Number(best.key)]} is the strongest weekday, averaging ${money(best.perDay)} per ${WEEKDAY_NAMES[Number(best.key)]}${worst ? `; ${WEEKDAY_NAMES[Number(worst.key)]} is the weakest at ${money(worst.perDay)}` : ''}. The busiest hour is ${peak.name}, with ${pct((peak.revenue / total) * 100)} of revenue.`,
            blocks: [
                  { type: 'chart', heading: 'Average revenue per weekday', chart: { type: 'bar', kind: 'money', labels: wd.map((g) => WEEKDAY_NAMES[Number(g.key)]), series: [{ name: 'Average per day', data: wd.map((g) => g.perDay) }] } },
                  { type: 'chart', heading: 'Revenue by hour of day', chart: { type: 'bar', kind: 'money', labels: hr.map((g) => g.name), series: [{ name: 'Revenue', data: hr.map((g) => g.revenue) }] } },
                  { type: 'table', heading: 'Weekdays', columns: [{ label: 'Weekday', kind: 'text' }, { label: 'Days counted', kind: 'count' }, { label: 'Average revenue / day', kind: 'money' }, { label: 'Average sales / day', kind: 'count' }], rows: wd.map((g) => [WEEKDAY_NAMES[Number(g.key)], g.days, g.perDay, Number((g.sales / Math.max(1, g.days)).toFixed(1))]) },
            ],
            method: ['Weekday figures are the average per occurrence of that weekday, not totals. Hours use the time on the invoice (Lagos time).'],
            caveats: ['A few unusually large sales can lift one weekday. Check the sales-count column too.', ...sharedCaveats(model, intent.period)],
            followups: ['Why did revenue change?', 'What will revenue be in the next 30 days?'],
      };
}
export { count };
