import { formatDay } from '@/pages/TimeSeries/utils/series';
import { costChange, pricePoints, productStates } from '../stock';
import { groupBy, select, allTime } from '../query';
import type { Answer } from '../types';
import { count, money, pct, plural } from '../text';
import { emptyAnswer, type Ctx } from './common';

export function productProfile(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const p = productStates(model).get(intent.product!);
      if (!p) return emptyAnswer('Product', intent, 'That product is not in the data.');
      const it = p.item;
      const sales = select(model, allTime(model), { itemIds: new Set([it.id]) });
      const weeks = groupBy(sales, 'week', { itemIds: new Set([it.id]) }).sort((a, b) => a.key.localeCompare(b.key)).slice(-26);
      const buyers = groupBy(sales, 'customer', { itemIds: new Set([it.id]) }).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
      const prices = pricePoints(p).slice(0, 6);
      const cc = costChange(p);
      const margin = p.revenueAll > 0 ? (p.profitAll / p.revenueAll) * 100 : null;
      const unitMargin = it.price > 0 ? ((it.price - it.cost) / it.price) * 100 : null;

      const status = p.units28 <= 0 && p.stockCost > 0 && (p.daysSinceSale ?? 999) >= 60 ? 'not selling and holding stock'
            : p.cover !== null && p.cover < 14 ? `running low (${Math.round(p.cover)} days left)`
            : p.cover !== null && p.cover > 180 ? `overstocked (${Math.round(p.cover)} days of cover)`
            : p.cover !== null ? `healthy (${Math.round(p.cover)} days of cover)` : 'idle';
      const lines: string[] = [];
      if (prices.length >= 2) {
            const [a, b] = prices;
            lines.push(`It has sold at ${prices.length} different prices. The most common is ${money(a.price)} (${count(a.units)} items on ${a.days} days); next is ${money(b.price)} (${count(b.units)} items on ${b.days} days). Price was not changed at random, so differences in volume do not prove the price caused them.`);
      }
      if (cc) lines.push(`Buying cost moved from ${money(cc.was)} to ${money(cc.now)} (${cc.pct >= 0 ? '+' : ''}${cc.pct.toFixed(1)}%) on the ${formatDay(cc.since)} receipt; the list price is ${money(it.price)}, a ${pct(unitMargin)} margin at current cost.`);
      if (it.tier === 'UNTIERED') lines.push('It has no price tier assigned, so it is left out of price-tier analysis.');

      return {
            title: it.name,
            understood: [`Product: ${it.name} (${it.category.toLowerCase()}, ${it.tier.toLowerCase()} tier)`, 'All history, not limited by the period'],
            headline: `${it.name} has sold ${count(p.unitsAll)} items for ${money(p.revenueAll)} (${pct(margin)} margin). Stock is ${status}${p.lastSold ? `; last sale ${formatDay(p.lastSold)}` : ''}.`,
            blocks: [
                  { type: 'kpis', items: [{ label: 'In stock', value: count(it.stock) }, { label: 'Sold / day (recent)', value: p.rate.toFixed(2) }, { label: 'Days of cover', value: p.cover === null ? '—' : String(Math.round(p.cover)) }, { label: 'Revenue, last 28 days', value: money(p.revenue28) }, { label: 'Cost price', value: money(it.cost) }, { label: 'List price', value: money(it.price) }] },
                  { type: 'chart', heading: 'Items sold per week (last 26 weeks)', chart: { type: 'bar', kind: 'count', labels: weeks.map((w) => w.name.replace('Week of ', '')), series: [{ name: 'Items', data: weeks.map((w) => w.units) }] } },
                  ...(lines.length ? [{ type: 'text', heading: 'Price and cost', body: lines } as const] : []),
                  { type: 'table', heading: 'Prices it has sold at', columns: [{ label: 'Unit price', kind: 'money' }, { label: 'Items', kind: 'count' }, { label: 'Days', kind: 'count' }, { label: 'Typical quantity', kind: 'count' }, { label: 'Profit per item', kind: 'money' }], rows: prices.map((x) => [x.price, x.units, x.days, x.typicalQty, x.unitProfit]) },
                  { type: 'table', heading: 'Who buys it', columns: [{ label: 'Customer', kind: 'text' }, { label: 'Revenue', kind: 'money' }, { label: 'Items', kind: 'count' }], rows: buyers.map((g) => [g.name, g.revenue, g.units]) },
            ],
            method: ['Selling rate = half the last 28 days’ units per day plus half the last 90 days’ (over the product’s age if newer). Cover = stock ÷ rate.'],
            caveats: ['For bought-together relationships use the Bundles page.', ...(p.age < 60 ? [`The product is only ${p.age} days old in the data, so its rate is rough.`] : [])],
            followups: [`What will ${it.name} sell in the next 30 days?`, 'Which products need reordering?', 'Which products are dead stock?'],
      };
}
export { plural };
