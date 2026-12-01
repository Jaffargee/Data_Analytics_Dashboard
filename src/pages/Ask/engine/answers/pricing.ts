import { addDays } from '@/pages/TimeSeries/utils/series';
import { select } from '../query';
import type { Answer, Block } from '../types';
import { count, money, pct, plural } from '../text';
import { emptyAnswer, sharedCaveats, understood, type Ctx, noSales } from './common';

/** Where selling price and margin are costing money: below-cost lines and discounts. */
export function pricing(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const sales = select(model, intent.period, intent.filters);
      if (!sales.length) return emptyAnswer('Pricing and discounts', intent, noSales(model, intent));
      let discounts = 0; let revenue = 0;
      const below = new Map<string, { name: string; lines: number; loss: number; units: number }>();
      const disc = new Map<string, { name: string; amount: number; sales: number }>();
      for (const s of sales) {
            revenue += s.total;
            for (const l of s.lines) {
                  if (l.item.adjustment) { if (l.total < 0 && l.item.name === 'Discount') { discounts -= l.total; const e = disc.get(String(s.customer.id)) ?? { name: s.customer.name, amount: 0, sales: 0 }; e.amount -= l.total; e.sales++; disc.set(String(s.customer.id), e); } continue; }
                  if (l.qty > 0 && l.cost > 0 && l.unitPrice < l.cost) {
                        const e = below.get(String(l.item.id)) ?? { name: l.item.name, lines: 0, loss: 0, units: 0 };
                        e.lines++; e.loss += (l.cost - l.unitPrice) * l.qty; e.units += l.qty; below.set(String(l.item.id), e);
                  }
            }
      }
      const b = [...below.values()].sort((a, c) => c.loss - a.loss);
      const d = [...disc.values()].sort((a, c) => c.amount - a.amount);
      const lossTotal = b.reduce((a, x) => a + x.loss, 0);
      return {
            title: 'Pricing and discounts',
            understood: understood(intent),
            headline: `Discounts cost ${money(discounts)} (${pct(revenue ? (discounts / (revenue + discounts)) * 100 : null, 2)} of sales before discount). ${b.length ? `${plural(b.length, 'product')} sold below cost, losing ${money(lossTotal)}.` : 'No product sold below its cost.'}`,
            blocks: [
                  ...(b.length ? [{ type: 'table', heading: 'Sold below cost', columns: [{ label: 'Product', kind: 'text' }, { label: 'Lines', kind: 'count' }, { label: 'Items', kind: 'count' }, { label: 'Loss', kind: 'money' }], rows: b.slice(0, 15).map((x) => [x.name, x.lines, x.units, x.loss]), asks: b.slice(0, 15).map((x) => `Tell me about ${x.name}`) } as Block] : []),
                  ...(d.length ? [{ type: 'table', heading: 'Who gets discounts', columns: [{ label: 'Customer', kind: 'text' }, { label: 'Discount', kind: 'money' }, { label: 'Sales', kind: 'count' }], rows: d.slice(0, 10).map((x) => [x.name, x.amount, x.sales]) } as Block] : []),
            ],
            method: ['Discounts are the negative “Discount” lines on invoices. Below cost means unit price under the recorded unit cost on a sale line.'],
            caveats: ['A below-cost sale can be deliberate (clearing old stock). Check whether the cost on file was current at the time.', ...sharedCaveats(model, intent.period)],
            followups: ['Which products are dead stock?', 'What should I do now?'],
      };
}
export { count, addDays };
