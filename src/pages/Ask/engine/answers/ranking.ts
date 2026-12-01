import { DIMENSION_LABELS, groupBy, select, totals, type Dimension, type Group } from '../query';
import type { Answer, Block, Cell } from '../types';
import { count, money, pct, plural, shortMoney } from '../text';
import { emptyAnswer, scopeText, sharedCaveats, understood, type Ctx, noSales } from './common';
import type { Metric } from '../parse';

const METRIC_LABEL: Record<Metric, string> = { revenue: 'revenue', profit: 'gross profit', units: 'items sold', margin: 'margin', sales: 'number of sales' };
const value = (g: Group, m: Metric) => (m === 'sales' ? g.sales : m === 'margin' ? g.margin : g[m]);

export function ranking(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      let { dimension, metric } = intent;
      const { filters, period } = intent;
      if (!intent.dimensionStated) dimension = intent.filterText.some((t) => t.startsWith('customer:')) || /\b(who)\b/.test(intent.raw.toLowerCase()) ? 'customer' : 'product';
      if (dimension === 'method' && (metric === 'units' || metric === 'profit' || metric === 'margin')) metric = 'revenue';

      const sales = select(model, period, filters);
      if (!sales.length) return emptyAnswer('Ranking', intent, noSales(model, intent));
      const now = totals(sales, filters, period);
      let groups = groupBy(sales, dimension, filters);
      // Margins on tiny samples mislead, so rank margin only among groups with real sales.
      if (metric === 'margin') groups = groups.filter((g) => g.revenue >= Math.max(50_000, now.revenue * 0.005) && g.margin !== null);
      groups = groups.filter((g) => value(g, metric) !== null);
      const calendar = dimension === 'weekday' || dimension === 'hour' || dimension === 'day' || dimension === 'week' || dimension === 'month';
      groups.sort((a, b) => (intent.ascending ? 1 : -1) * ((value(a, metric) ?? 0) - (value(b, metric) ?? 0)));
      const top = groups.slice(0, intent.limit);

      const fmt = (v: number | null) => (v === null ? '—' : metric === 'revenue' || metric === 'profit' ? money(v) : metric === 'margin' ? pct(v) : count(v));
      const total = groups.reduce((a, g) => a + (metric === 'margin' ? 0 : value(g, metric) ?? 0), 0);
      const label = DIMENSION_LABELS[dimension].toLowerCase();
      const named = dimension === 'customer' ? top.find((g) => !g.name.includes('(catch-all)')) : undefined;
      const lead = named ?? top[0];
      const direction = intent.ascending ? 'lowest' : 'highest';

      const columns: { label: string; kind: 'text' | 'money' | 'count' | 'percent' }[] = [{ label: DIMENSION_LABELS[dimension], kind: 'text' }, { label: 'Revenue', kind: 'money' }];
      if (dimension !== 'method') columns.push({ label: 'Gross profit', kind: 'money' }, { label: 'Margin', kind: 'percent' }, { label: 'Items', kind: 'count' });
      columns.push({ label: 'Sales', kind: 'count' });
      if (dimension === 'product' || dimension === 'category' || dimension === 'tier') columns.push({ label: 'Share', kind: 'percent' });
      const rows: Cell[][] = top.map((g) => {
            const r: Cell[] = [g.name, g.revenue];
            if (dimension !== 'method') r.push(g.profit, g.margin, g.units);
            r.push(g.sales);
            if (dimension === 'product' || dimension === 'category' || dimension === 'tier') r.push(now.revenue ? (g.revenue / now.revenue) * 100 : null);
            return r;
      });

      const blocks: Block[] = [];
      if (calendar && dimension !== 'day') {
            blocks.push({
                  type: 'chart', heading: `${METRIC_LABEL[metric][0].toUpperCase() + METRIC_LABEL[metric].slice(1)} by ${label}`,
                  chart: {
                        type: 'bar', kind: metric === 'revenue' || metric === 'profit' ? 'money' : metric === 'margin' ? 'percent' : 'count',
                        labels: [...groups].sort((a, b) => a.key.localeCompare(b.key)).map((g) => g.name),
                        series: [{ name: METRIC_LABEL[metric], data: [...groups].sort((a, b) => a.key.localeCompare(b.key)).map((g) => value(g, metric)) }],
                  },
            });
      } else {
            blocks.push({
                  type: 'chart', heading: `${top.length} by ${METRIC_LABEL[metric]}`,
                  chart: {
                        type: 'hbar', kind: metric === 'revenue' || metric === 'profit' ? 'money' : metric === 'margin' ? 'percent' : 'count',
                        labels: top.map((g) => g.name), series: [{ name: METRIC_LABEL[metric], data: top.map((g) => value(g, metric)) }],
                  },
            });
      }
      blocks.push({
            type: 'table', heading: 'Detail', columns, rows,
            asks: top.map((g) => dimension === 'product' ? `Tell me about ${g.name}` : dimension === 'customer' && !g.name.includes('(catch-all)') ? `Tell me about ${g.name}` : null),
            note: dimension === 'method' ? 'Revenue by method is money received. A sale paid two ways is split between them.' : undefined,
      });

      const share = lead && total && metric !== 'margin' ? ` (${pct(((value(lead, metric) ?? 0) / total) * 100)} of the total)` : '';
      return {
            title: `${intent.ascending ? 'Lowest' : 'Top'} ${label}s by ${METRIC_LABEL[metric]}${scopeText(intent)}`,
            understood: understood(intent),
            headline: lead ? `${named && named !== top[0] ? 'Leaving out catch-all accounts, ' : ''}${lead.name} has the ${direction} ${METRIC_LABEL[metric]} of any ${label}: ${fmt(value(lead, metric))}${share}, in ${period.label}.` : 'Nothing to rank.',
            blocks,
            method: [`Grouped ${plural(sales.length, 'sale')} by ${label} and ranked by ${METRIC_LABEL[metric]}.`, metric === 'margin' ? 'Only groups with meaningful revenue are ranked on margin.' : 'Bookkeeping lines (Discount, Store Account Payment) are not counted as products.'],
            caveats: [...sharedCaveats(model, period), ...(dimension === 'customer' ? ['Catch-all accounts (walk-in, shop and similar) mix many buyers, so they are labelled and cannot be read as one customer.'] : [])],
            followups: ['Why did revenue change?', 'Which products need reordering?', `Top ${label}s by gross profit`].filter((f) => !f.toLowerCase().includes(METRIC_LABEL[metric])),
      };
}
