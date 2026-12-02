import { daysBetween, groupBy, select, totals, pctChange, type Dimension } from '../query';
import type { Answer, Block, Cell } from '../types';
import { count, money, movement, pct, signedMoney, list } from '../text';
import { emptyAnswer, kpis, periodPair, scopeText, sharedCaveats, trendChart, understood, type Ctx, noSales } from './common';

/** Revenue change = effect of more/fewer sales + effect of bigger/smaller baskets + effect of price per item. Adds up exactly. */
function lmdi(now: { revenue: number; sales: number; units: number }, was: { revenue: number; sales: number; units: number }) {
      if ([...Object.values(now), ...Object.values(was)].some((v) => v <= 0)) return null;
      const change = now.revenue - was.revenue;
      const logMean = Math.abs(change) < 1e-9 ? now.revenue : change / Math.log(now.revenue / was.revenue);
      const f = (label: string, a: number, b: number, hint: [string, string]) => ({ label, effect: logMean * Math.log(a / b), hint });
      return {
            change,
            parts: [
                  f('Number of sales', now.sales, was.sales, ['more sales', 'fewer sales']),
                  f('Items per sale', now.units / now.sales, was.units / was.sales, ['bigger baskets', 'smaller baskets']),
                  f('Revenue per item', now.revenue / now.units, was.revenue / was.units, ['higher prices or dearer items', 'lower prices or cheaper items']),
            ],
      };
}

function movers(ctx: Ctx, dim: Dimension, title: string, nameCol: string): { block: Block; top: { name: string; delta: number }[] } | null {
      const { model, intent } = ctx;
      const { prev } = periodPair(ctx);
      const a = new Map(groupBy(select(model, intent.period, intent.filters), dim, intent.filters).map((g) => [g.key, g]));
      const b = new Map(groupBy(select(model, prev, intent.filters), dim, intent.filters).map((g) => [g.key, g]));
      const rows = [...new Set([...a.keys(), ...b.keys()])].map((k) => {
            const n = a.get(k); const w = b.get(k);
            return { name: (n ?? w)!.name, now: n?.revenue ?? 0, was: w?.revenue ?? 0, delta: (n?.revenue ?? 0) - (w?.revenue ?? 0), key: k };
      }).filter((r) => r.delta !== 0);
      if (!rows.length) return null;
      rows.sort((x, y) => y.delta - x.delta);
      const shown = [...rows.slice(0, 5), ...rows.slice(-5).filter((r) => !rows.slice(0, 5).includes(r))].filter((r) => (r.delta > 0) === (rows.indexOf(r) < 5) || true);
      const uniq = [...new Map(shown.map((r) => [r.key, r])).values()];
      return {
            top: rows.map((r) => ({ name: r.name, delta: r.delta })),
            block: {
                  type: 'table', heading: title,
                  columns: [{ label: nameCol, kind: 'text' }, { label: 'This period', kind: 'money' }, { label: 'Before', kind: 'money' }, { label: 'Change', kind: 'money' }],
                  rows: uniq.map((r): Cell[] => [r.name, r.now, r.was, r.delta]),
                  asks: uniq.map((r) => (dim === 'product' ? `Tell me about ${r.name}` : null)),
            },
      };
}

export function why(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const { filters, period } = intent;
      const { prev, comparable } = periodPair(ctx);
      const salesNow = select(model, period, filters);
      if (!salesNow.length) return emptyAnswer('Why did it change?', intent, noSales(model, intent));
      if (!comparable) return emptyAnswer('Why did it change?', intent, `Your data does not cover the earlier period (${prev.label}), so there is nothing to compare with. Try a shorter period.`, ['How did the last 30 days go?']);
      const salesPrev = select(model, prev, filters);
      if (!salesPrev.length) return emptyAnswer('Why did it change?', intent, `There were no matching sales in ${prev.label}, so there is no earlier level to explain the change from.`);

      const now = totals(salesNow, filters, period);
      const was = totals(salesPrev, filters, prev);
      const split = lmdi(now, was);
      const blocks: Block[] = [{ type: 'kpis', items: kpis(now, was) }, { type: 'chart', heading: 'Revenue over the period', chart: trendChart(ctx, period, filters) }];
      const lines: string[] = [];

      if (split) {
            const sorted = [...split.parts].sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
            blocks.push({
                  type: 'table', heading: 'What made up the change in revenue',
                  columns: [{ label: 'Factor', kind: 'text' }, { label: 'Effect on revenue', kind: 'money' }, { label: 'Share of change', kind: 'percent' }],
                  rows: split.parts.map((p): Cell[] => [p.label, p.effect, Math.abs(split.change) > 1 ? (p.effect / split.change) * 100 : null]),
                  note: 'Revenue = number of sales × items per sale × revenue per item. The three effects add up to the total change.',
            });
            const lead = sorted[0];
            lines.push(`The biggest factor was ${lead.label.toLowerCase()} (${signedMoney(lead.effect)}), meaning ${lead.effect >= 0 ? lead.hint[0] : lead.hint[1]}.`);
      }
      const profitChange = now.profit - was.profit;
      if (was.margin !== null && now.margin !== null && was.revenue > 0) {
            const usual = was.profit / was.revenue;
            const fromVolume = (now.revenue - was.revenue) * usual;
            const fromMargin = (now.margin / 100 - usual) * now.revenue;
            blocks.push({
                  type: 'table', heading: 'What made up the change in gross profit',
                  columns: [{ label: 'Factor', kind: 'text' }, { label: 'Effect on profit', kind: 'money' }],
                  rows: [['Change in revenue, at the earlier margin', fromVolume], ['Change in margin rate', fromMargin], ['Total change', profitChange]],
            });
            lines.push(`Gross profit ${movement(pctChange(now.profit, was.profit))}: ${signedMoney(fromVolume)} from revenue and ${signedMoney(fromMargin)} from margin (${pct(was.margin)} before, ${pct(now.margin)} now).`);
      }

      const found: Record<string, { name: string; delta: number }[]> = {};
      const dims: [Dimension, string, string][] = [['product', 'Products behind the change', 'Product'], ['customer', 'Customers behind the change', 'Customer'], ['category', 'Categories', 'Category'], ['tier', 'Price tiers', 'Tier'], ['method', 'Payment methods', 'Method']];
      for (const [dim, title, col] of dims) {
            if (dim === 'customer' && filters.customerIds) continue;
            const m = movers(ctx, dim, title, col);
            if (m) { blocks.push(m.block); found[dim] = m.top; }
      }
      const up = found.product?.[0]; const down = found.product?.[found.product.length - 1];
      if (up && down && up.delta > 0) lines.push(`Among products, ${up.name} added the most (${signedMoney(up.delta)})${down.delta < 0 ? ` and ${down.name} lost the most (${signedMoney(down.delta)})` : ''}.`);
      const cu = found.customer?.[0]; const cd = found.customer?.[found.customer.length - 1];
      if (cu && cu.delta > 0) lines.push(`Among customers, ${cu.name} added the most (${signedMoney(cu.delta)})${cd && cd.delta < 0 ? ` and ${cd.name} lost the most (${signedMoney(cd.delta)})` : ''}.`);

      const mismatch = daysBetween(period.from, period.to) !== daysBetween(prev.from, prev.to);
      return {
            title: `Why revenue changed${scopeText(intent)}`,
            understood: [...understood(intent), `Compared with ${prev.label}`],
            headline: `Revenue ${movement(pctChange(now.revenue, was.revenue))} (${signedMoney(now.revenue - was.revenue)}). ${lines[0] ?? ''}`.trim(),
            blocks: [{ type: 'text', heading: 'In plain words', body: lines }, ...blocks],
            method: ['A log-mean (LMDI) split attributes the revenue change to sales count, basket size and price per item, with no leftover.', 'Product, customer, category, tier and method tables show each one’s revenue now against the earlier period.'],
            caveats: [
                  'This shows where the change came from, not why customers behaved that way. Causes outside the data (a supplier delay, a holiday, a competitor) need your judgement.',
                  ...(mismatch ? [`The periods differ in length (${daysBetween(period.from, period.to)} vs ${daysBetween(prev.from, prev.to)} days), which explains part of the change.`] : []),
                  ...sharedCaveats(model, period),
            ],
            followups: ['Which customers stopped buying?', 'What will revenue be in the next 30 days?', 'What should I do now?'],
      };
}

export function compare(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const { filters, period } = intent;
      // "X tier vs Y tier" or "A vs B category": put the named groups side by side.
      const side: { dim: Dimension; keys: string[]; label: string } | null = filters.tiers && filters.tiers.size >= 2 ? { dim: 'tier', keys: [...filters.tiers], label: 'price tiers' }
            : filters.categories && filters.categories.size >= 2 ? { dim: 'category', keys: [...filters.categories], label: 'categories' }
            : filters.methods && filters.methods.size >= 2 ? { dim: 'method', keys: [...filters.methods], label: 'payment methods' } : null;
      if (side) {
            const sales = select(model, period, { ...filters, tiers: undefined, categories: undefined, methods: undefined });
            const all = totals(sales, {}, period);
            const groups = groupBy(sales, side.dim).filter((g) => side.keys.includes(g.key));
            if (!groups.length) return emptyAnswer('Comparison', intent, noSales(model, intent));
            groups.sort((a, b) => b.revenue - a.revenue);
            const lead = groups[0];
            return {
                  title: `Comparison of ${side.label}`,
                  understood: understood(intent),
                  headline: `${lead.name} led with ${money(lead.revenue)} (${pct(all.revenue ? (lead.revenue / all.revenue) * 100 : null)} of all revenue)${groups[1] ? `, ahead of ${groups[1].name} at ${money(groups[1].revenue)}` : ''}.`,
                  blocks: [
                        { type: 'chart', heading: 'Revenue', chart: { type: 'bar', kind: 'money', labels: groups.map((g) => g.name), series: [{ name: 'Revenue', data: groups.map((g) => g.revenue) }] } },
                        { type: 'table', heading: 'Side by side', columns: [{ label: 'Group', kind: 'text' }, { label: 'Revenue', kind: 'money' }, { label: 'Gross profit', kind: 'money' }, { label: 'Margin', kind: 'percent' }, { label: 'Items', kind: 'count' }, { label: 'Sales', kind: 'count' }, { label: 'Customers', kind: 'count' }], rows: groups.map((g): Cell[] => [g.name, g.revenue, side.dim === 'method' ? null : g.profit, side.dim === 'method' ? null : g.margin, g.units, g.sales, g.customers]) },
                  ],
                  method: ['Each group’s line items (or money received, for payment methods) in the period.'],
                  caveats: sharedCaveats(model, period),
                  followups: ['Why did revenue change?', 'Which products need reordering?'],
            };
      }
      const a = why(ctx);
      return { ...a, title: a.title.replace('Why revenue changed', 'Comparison') };
}
export { list, count };
