import { formatDay } from '@/pages/TimeSeries/utils/series';
import { groupBy, select, totals } from '../query';
import type { Answer, Block } from '../types';
import { count, money, pct, plural } from '../text';
import { headlineChange, kpis, periodPair, scopeText, sharedCaveats, trendChart, understood, emptyAnswer, type Ctx, noSales } from './common';

/** The default answer: how a period went, against the one before it. */
export function performance(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const { filters, period } = intent;
      const sales = select(model, period, filters);
      if (!sales.length) return emptyAnswer(`Performance${scopeText(intent)}`, intent, noSales(model, intent), ['How did the last 30 days go?', 'What should I do now?']);

      const now = totals(sales, filters, period);
      const { prev, comparable } = periodPair(ctx);
      const was = comparable ? totals(select(model, prev, filters), filters, prev) : null;

      const blocks: Block[] = [{ type: 'kpis', items: kpis(now, was) }, { type: 'chart', heading: 'Revenue over time', chart: trendChart(ctx, period, filters) }];

      const products = groupBy(sales, 'product', filters).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
      if (products.length) blocks.push({
            type: 'table', heading: 'Top products',
            columns: [{ label: 'Product', kind: 'text' }, { label: 'Revenue', kind: 'money' }, { label: 'Share', kind: 'percent' }, { label: 'Units', kind: 'count' }, { label: 'Margin', kind: 'percent' }],
            rows: products.map((g) => [g.name, g.revenue, now.revenue ? (g.revenue / now.revenue) * 100 : null, g.units, g.margin]),
            asks: products.map((g) => `Tell me about ${g.name}`),
      });
      if (!filters.customerIds) {
            const customers = groupBy(sales, 'customer', filters).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
            blocks.push({
                  type: 'table', heading: 'Top customers',
                  columns: [{ label: 'Customer', kind: 'text' }, { label: 'Revenue', kind: 'money' }, { label: 'Share', kind: 'percent' }, { label: 'Sales', kind: 'count' }],
                  rows: customers.map((g) => [g.name, g.revenue, now.revenue ? (g.revenue / now.revenue) * 100 : null, g.sales]),
                  asks: customers.map((g) => { const c = [...model.customers.values()].find((x) => String(x.id) === g.key); return c && !c.catchAll ? `Tell me about ${c.name}` : null; }),
            });
      }

      const head = headlineChange('Revenue', now.revenue, was?.revenue ?? null, prev.label);
      return {
            title: `Performance${scopeText(intent)}`,
            understood: understood(intent),
            headline: `${head} That came from ${plural(now.sales, 'sale')} averaging ${money(now.avgSale ?? 0)}, with ${pct(now.margin)} gross margin.`,
            blocks,
            method: ['Revenue is the invoice total, as on the other pages. Gross profit is selling price minus recorded cost, including discount lines.', `Compared with ${prev.label}.`],
            caveats: [...sharedCaveats(model, period), ...(comparable ? [] : ['There is no complete earlier period to compare with, so no change is shown.'])],
            followups: ['Why did revenue change?', 'What will revenue be in the next 30 days?', 'Which customers stopped buying?'],
      };
}
