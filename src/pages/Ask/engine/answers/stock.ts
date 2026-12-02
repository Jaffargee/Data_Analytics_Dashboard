import { addDays, formatDay } from '@/pages/TimeSeries/utils/series';
import { DEAD_DAYS, OVERSTOCK_COVER_DAYS, REORDER_COVER_DAYS, REORDER_TARGET_DAYS, TARGET_COVER_DAYS, costChange, deadList, overstockList, productStates, reorderList } from '../stock';
import type { Answer, Block } from '../types';
import { count, money, shortMoney, plural } from '../text';
import { sharedCaveats, understood, type Ctx } from './common';

export function stock(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const states = productStates(model);
      const kind = intent.stockKind;
      const reorder = reorderList(states);
      const dead = deadList(states);
      const over = overstockList(states);
      const blocks: Block[] = [];
      const cats = intent.filters.categories;
      const inCat = <T extends { item: { category: string } }>(rows: T[]) => (cats ? rows.filter((r) => cats.has(r.item.category)) : rows);
      const R = inCat(reorder); const D = inCat(dead); const O = inCat(over);

      if (kind === 'all' || kind === 'reorder') blocks.push({
            type: 'table', heading: `Running low: under ${REORDER_COVER_DAYS} days of stock at the recent selling rate`,
            columns: [{ label: 'Product', kind: 'text' }, { label: 'In stock', kind: 'count' }, { label: 'Sold / day', kind: 'count' }, { label: 'Days left', kind: 'count' }, { label: 'Suggested order', kind: 'count' }, { label: 'Sales at risk / week', kind: 'money' }],
            rows: R.slice(0, 15).map((p) => [p.item.name, p.item.stock, Number(p.rate.toFixed(2)), Number((p.cover ?? 0).toFixed(1)), p.suggestedUnits, p.weeklyRevenueAtRisk]),
            asks: R.slice(0, 15).map((p) => `Tell me about ${p.item.name}`),
            note: `Suggested order brings stock to ${REORDER_TARGET_DAYS} days at the recent rate. Only products with at least 5 sales in 90 days are listed.`,
      });
      if (kind === 'all' || kind === 'dead') blocks.push({
            type: 'table', heading: `Not selling: stock but no sale in ${DEAD_DAYS}+ days`,
            columns: [{ label: 'Product', kind: 'text' }, { label: 'In stock', kind: 'count' }, { label: 'Money tied up (cost)', kind: 'money' }, { label: 'Days since last sale', kind: 'count' }, { label: 'In clearance sheet', kind: 'text' }],
            rows: D.slice(0, 15).map((p) => [p.item.name, p.item.stock, p.stockCost, p.daysSinceSale, model.clearanceIds.has(p.item.id) ? 'Yes' : 'No']),
            asks: D.slice(0, 15).map((p) => `Tell me about ${p.item.name}`),
      });
      if (kind === 'all' || kind === 'overstock') blocks.push({
            type: 'table', heading: `Too much: more than ${OVERSTOCK_COVER_DAYS} days of stock, still selling`,
            columns: [{ label: 'Product', kind: 'text' }, { label: 'In stock', kind: 'count' }, { label: 'Days of cover', kind: 'count' }, { label: `Excess over ${TARGET_COVER_DAYS} days (cost)`, kind: 'money' }],
            rows: O.slice(0, 15).map((p) => [p.item.name, p.item.stock, Math.round(p.cover ?? 0), p.excessCost]),
            asks: O.slice(0, 15).map((p) => `Tell me about ${p.item.name}`),
      });
      if (kind === 'all' || kind === 'dead' || kind === 'overstock') {
            const byCat = new Map<string, number>();
            for (const p of [...D, ...O.map((x) => ({ ...x, stockCost: x.excessCost }))]) byCat.set(p.item.category, (byCat.get(p.item.category) ?? 0) + p.stockCost);
            const rows = [...byCat].sort((a, b) => b[1] - a[1]);
            if (rows.length) blocks.unshift({ type: 'chart', heading: 'Idle or excess stock by category (at cost)', chart: { type: 'hbar', kind: 'money', labels: rows.map((r) => r[0]), series: [{ name: 'Cost', data: rows.map((r) => r[1]) }] } });
      }

      const deadCost = D.reduce((a, p) => a + p.stockCost, 0);
      const excess = O.reduce((a, p) => a + p.excessCost, 0);
      const parts: string[] = [];
      if (kind !== 'dead' && kind !== 'overstock') parts.push(`${plural(R.length, 'product')} will run out within ${REORDER_COVER_DAYS} days at the recent rate${R[0] ? `, led by ${R[0].item.name} (${Math.round(R[0].cover ?? 0)} days left)` : ''}`);
      if (kind !== 'reorder' && kind !== 'overstock') parts.push(`${shortMoney(deadCost)} of stock at cost sits in ${plural(D.length, 'product')} with no sale in ${DEAD_DAYS}+ days`);
      if (kind !== 'reorder' && kind !== 'dead') parts.push(`${shortMoney(excess)} is excess stock across ${plural(O.length, 'product')}`);

      const squeezed = [...states.values()].map((p) => ({ p, c: costChange(p) })).filter((x) => x.c && x.c.pct >= 3 && x.p.rate > 0).sort((a, b) => b.p.rate * b.p.item.cost - a.p.rate * a.p.item.cost).slice(0, 5);
      const lastImport = model.lastReceiptDay;
      return {
            title: `Stock${cats ? `: ${[...cats].join(', ')}` : ''}`,
            understood: [`Stock is the quantity on hand now; selling rates use ${formatDay(addDays(model.asOf, -89))} to ${formatDay(model.asOf)}`, ...(cats ? [`Category: ${[...cats].join(', ')}`] : [])],
            headline: parts.join('. ') + '.',
            blocks: [...blocks, ...(squeezed.length && kind !== 'dead' ? [{ type: 'text', heading: 'Buying cost is rising on fast sellers', body: squeezed.map((x) => `${x.p.item.name}: cost went from ${money(x.c!.was)} to ${money(x.c!.now)} (+${x.c!.pct.toFixed(1)}%) on the ${formatDay(x.c!.since)} receipt. Check the selling price still protects your margin.`) } as Block] : [])],
            method: [
                  `Rate = half the last 28 days’ units per day plus half the last 90 days’, so one busy week does not dominate. Days left = stock ÷ rate.`,
                  `“Not selling” means stock on hand and no sale for ${DEAD_DAYS}+ days (products younger than ${DEAD_DAYS} days are skipped). “Too much” means more than ${OVERSTOCK_COVER_DAYS} days of cover; excess is stock above ${TARGET_COVER_DAYS} days of cover, valued at cost.`,
            ],
            caveats: [
                  'Quantities come from the stock count in your POS. If counts are wrong or goods were not booked in, these lists will be wrong too.',
                  ...(lastImport && lastImport < addDays(model.asOf, -14) ? [`Purchase receipts were last imported up to ${formatDay(lastImport)}. Newer purchases are missing, which affects cost-change notes but not the stock on hand.`] : []),
                  'Demand can change with season and events; a rate based on recent months may under- or over-state it.',
                  ...sharedCaveats(model, { from: model.asOf, to: model.asOf, label: '' }).filter((c) => c.includes('progress')),
            ],
            followups: ['What should I do now?', 'Which products are dead stock?', 'What will revenue be in the next 30 days?'],
      };
}
