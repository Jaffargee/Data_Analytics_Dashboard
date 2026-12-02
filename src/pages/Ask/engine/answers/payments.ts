import { groupBy, select, totals } from '../query';
import { methodLabel } from '@/pages/TimeSeries/utils/day';
import type { Answer } from '../types';
import { money, pct } from '../text';
import { emptyAnswer, headlineChange, periodPair, scopeText, sharedCaveats, understood, type Ctx, noSales } from './common';

export function payments(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const sales = select(model, intent.period, intent.filters);
      if (!sales.length) return emptyAnswer('Payments', intent, noSales(model, intent));
      const { prev, comparable } = periodPair(ctx);
      const now = groupBy(sales, 'method', intent.filters).sort((a, b) => b.revenue - a.revenue);
      const before = new Map(groupBy(select(model, prev, intent.filters), 'method', intent.filters).map((g) => [g.key, g]));
      const total = now.reduce((a, g) => a + g.revenue, 0);
      const split = sales.filter((s) => s.payments.length > 1).length;
      const lead = now[0];
      const underpaid = sales.filter((s) => s.total - s.payments.reduce((a, p) => a + p.amount, 0) > 1).length;
      return {
            title: `Payments${scopeText(intent)}`,
            understood: understood(intent),
            headline: `${lead.name} took the most money: ${money(lead.revenue)} (${pct((lead.revenue / total) * 100)} of ${money(total)} received).`,
            blocks: [
                  { type: 'chart', heading: 'Money received by method', chart: { type: 'hbar', kind: 'money', labels: now.map((g) => g.name), series: [{ name: 'Received', data: now.map((g) => g.revenue) }] } },
                  { type: 'table', heading: 'By method', columns: [{ label: 'Method', kind: 'text' }, { label: 'Received', kind: 'money' }, { label: 'Share', kind: 'percent' }, { label: 'Sales', kind: 'count' }, ...(comparable ? [{ label: 'Before', kind: 'money' as const }] : [])], rows: now.map((g) => [g.name, g.revenue, (g.revenue / total) * 100, g.sales, ...(comparable ? [before.get(g.key)?.revenue ?? 0] : [])]) },
            ],
            method: ['Money received per method from the payment records. A sale paid two ways counts under each method for the part paid with it.'],
            caveats: [`${split} sales in this period were paid with more than one method.`, ...(underpaid ? [`${underpaid} sales had less money recorded than the invoice total (unpaid balance or missing payment record).`] : []), ...sharedCaveats(model, intent.period)],
            followups: ['Why did revenue change?', 'When do most sales happen?'],
      };
}
export { methodLabel, totals, headlineChange };
