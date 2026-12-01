// Looks across everything for problems and opportunities, ranks them by naira at stake, and says what to do.
import { addDays, formatDay } from '@/pages/TimeSeries/utils/series';
import { customerStates, lapsedList } from './customers';
import type { Finding, Severity } from './types';
import type { Model } from './model';
import { allTime, covered, lastDays, previousPeriod, select, totals } from './query';
import { DEAD_DAYS, costChange, deadList, overstockList, productStates, reorderList } from './stock';
import { money, pct, plural, shortMoney, movement } from './text';

const SEV: Record<Severity, number> = { urgent: 0, important: 1, watch: 2, good: 3 };

export function findings(model: Model): Finding[] {
      const out: Finding[] = [];
      const add = (f: Finding) => out.push(f);
      const states = productStates(model);

      // 1. Running out of fast sellers
      const reorder = reorderList(states);
      if (reorder.length) {
            const risk = reorder.slice(0, 8).reduce((a, p) => a + p.weeklyRevenueAtRisk, 0);
            const soon = reorder.filter((p) => (p.cover ?? 99) < 7).length;
            add({
                  id: 'reorder', area: 'Stock', severity: soon >= 3 ? 'urgent' : 'important',
                  title: `${plural(reorder.length, 'fast-selling product')} will run out within 2 weeks`,
                  evidence: `${reorder.slice(0, 3).map((p) => `${p.item.name} (${Math.round(p.cover ?? 0)} days left)`).join(', ')}${reorder.length > 3 ? ' and others' : ''}. ${soon} will run out within a week.`,
                  why: 'Each item sells regularly, so an empty shelf loses sales that are usually made.',
                  action: `Reorder the top ${Math.min(8, reorder.length)} on the list first. The suggested quantities restore about 30 days of stock.`,
                  value: risk, valueLabel: 'sales per week at risk', ask: 'Which products need reordering?',
            });
      }
      // 2. Dead stock
      const dead = deadList(states);
      const deadCost = dead.reduce((a, p) => a + p.stockCost, 0);
      if (deadCost > 0) {
            const notListed = dead.filter((p) => !model.clearanceIds.has(p.item.id));
            add({
                  id: 'dead', area: 'Stock', severity: deadCost > 5_000_000 ? 'important' : 'watch',
                  title: `${shortMoney(deadCost)} of capital is in ${plural(dead.length, 'product')} not sold for ${DEAD_DAYS}+ days`,
                  evidence: `Largest: ${dead.slice(0, 3).map((p) => `${p.item.name} (${shortMoney(p.stockCost)})`).join(', ')}. ${notListed.length} of them are not in your clearance sheet.`,
                  why: 'Money in stock that is not moving cannot fund the products that are.',
                  action: 'Put the largest into promotions or bundles first, and stop reordering them. Check the clearance sheet for any not yet listed.',
                  value: deadCost, valueLabel: 'tied up at cost', ask: 'Which products are dead stock?',
            });
      }
      // 3. Overstock
      const over = overstockList(states);
      const excess = over.reduce((a, p) => a + p.excessCost, 0);
      if (excess > 1_000_000) add({
            id: 'over', area: 'Stock', severity: 'watch',
            title: `${shortMoney(excess)} of stock is above 90 days of cover in ${plural(over.length, 'product')}`,
            evidence: `Largest excess: ${over.slice(0, 3).map((p) => `${p.item.name} (${Math.round(p.cover ?? 0)} days of cover)`).join(', ')}.`,
            why: 'They sell, but you hold far more than you will sell soon.',
            action: 'Skip reorders on these until cover drops below about 90 days.',
            value: excess, valueLabel: 'excess at cost', ask: 'Which products are overstocked?',
      });

      // 4. Lapsed customers
      const lapsed = lapsedList(customerStates(model));
      if (lapsed.length) {
            const monthly = lapsed.reduce((a, c) => a + c.monthlyValue, 0);
            add({
                  id: 'lapsed', area: 'Customers', severity: monthly > 3_000_000 ? 'important' : 'watch',
                  title: `${plural(lapsed.length, 'regular customer')} ${lapsed.length === 1 ? 'has' : 'have'} gone quiet`,
                  evidence: `${lapsed.slice(0, 3).map((c) => `${c.customer.name} (${c.daysQuiet} days, usually every ${Math.round(c.usualGap ?? 0)})`).join(', ')}. They used to spend about ${shortMoney(monthly)} a month together.`,
                  why: 'Regular buyers rarely announce they are leaving. A long gap compared with their own habit is the earliest sign.',
                  action: 'Call the biggest few this week and ask what they need. Offer their usual products first.',
                  value: monthly, valueLabel: 'monthly spend at risk', ask: 'Which customers stopped buying?',
            });
      }

      // 5. Revenue and margin trend
      const p28 = lastDays(model, 28);
      const prev = previousPeriod(p28);
      if (covered(model, prev)) {
            const a = totals(select(model, p28), {}, p28); const b = totals(select(model, prev), {}, prev);
            const change = b.revenue ? ((a.revenue - b.revenue) / b.revenue) * 100 : null;
            if (change !== null && Math.abs(change) >= 8) add({
                  id: 'trend', area: 'Sales trend', severity: change < 0 ? 'important' : 'good',
                  title: `Revenue is ${movement(change)} over the last 28 days`,
                  evidence: `${money(a.revenue)} against ${money(b.revenue)} in the 28 days before, from ${a.sales.toLocaleString()} sales against ${b.sales.toLocaleString()}.`,
                  why: change < 0 ? 'See which factor (sales count, basket size or price per item) moved.' : 'Find out what is driving it so it can be repeated.',
                  action: change < 0 ? 'Open the explanation, then act on the biggest customer or product drop.' : 'Check stock on the products driving the rise so growth is not capped by empty shelves.',
                  value: Math.abs(a.revenue - b.revenue), valueLabel: 'revenue change', ask: 'Why did revenue change in the last 28 days?',
            });
            if (a.margin !== null && b.margin !== null && Math.abs(a.margin - b.margin) >= 1) add({
                  id: 'margin', area: 'Pricing & profit', severity: a.margin < b.margin ? 'important' : 'good',
                  title: `Gross margin ${a.margin < b.margin ? 'fell' : 'rose'} from ${pct(b.margin)} to ${pct(a.margin)}`,
                  evidence: `On ${money(a.revenue)} of revenue, that is about ${money(Math.abs(a.margin - b.margin) / 100 * a.revenue)} ${a.margin < b.margin ? 'less' : 'more'} profit than the earlier margin would give.`,
                  why: a.margin < b.margin ? 'Either costs rose, discounts grew, or the mix moved to lower-margin products.' : 'Mix or pricing is improving.',
                  action: a.margin < b.margin ? 'Check buying cost increases and discounts below, and consider raising prices on fast sellers.' : 'Keep the pricing; check it is not slowing volume.',
                  value: Math.abs(a.margin - b.margin) / 100 * a.revenue, valueLabel: 'profit effect', ask: 'Why did gross profit change in the last 28 days?',
            });
      }

      // 6. Selling below cost (last 90 days)
      const d90 = addDays(model.asOf, -89);
      let loss = 0; const lossItems = new Map<string, number>();
      for (const s of select(model, { from: d90, to: model.asOf, label: '' })) for (const l of s.lines) {
            if (l.item.adjustment || l.qty <= 0 || l.cost <= 0 || l.unitPrice >= l.cost) continue;
            const v = (l.cost - l.unitPrice) * l.qty; loss += v; lossItems.set(l.item.name, (lossItems.get(l.item.name) ?? 0) + v);
      }
      if (loss > 100_000) {
            const top = [...lossItems].sort((a, b) => b[1] - a[1]);
            add({
                  id: 'belowcost', area: 'Pricing & profit', severity: loss > 1_000_000 ? 'important' : 'watch',
                  title: `${money(loss)} lost on sales below cost in 90 days`,
                  evidence: `Most from ${top.slice(0, 3).map(([n, v]) => `${n} (${shortMoney(v)})`).join(', ')}.`,
                  why: 'The selling price was lower than what the item cost.',
                  action: 'Check whether these were deliberate clearances or mistakes at the till, and whether the cost on file is current.',
                  value: loss, valueLabel: 'lost in 90 days', ask: 'Show pricing and discounts in the last 90 days',
            });
      }

      // 7. Buying cost rising on fast sellers
      const rising = [...states.values()].map((p) => ({ p, c: costChange(p) })).filter((x) => x.c && x.c.pct >= 5 && x.p.rate > 0 && x.c.since >= addDays(model.asOf, -120));
      if (rising.length) {
            const impact = rising.reduce((a, x) => a + (x.c!.now - x.c!.was) * x.p.rate * 30, 0);
            rising.sort((a, b) => (b.c!.now - b.c!.was) * b.p.rate - (a.c!.now - a.c!.was) * a.p.rate);
            add({
                  id: 'costs', area: 'Pricing & profit', severity: 'watch',
                  title: `Buying cost rose 5%+ on ${plural(rising.length, 'product')} you still sell`,
                  evidence: `${rising.slice(0, 3).map((x) => `${x.p.item.name} ${money(x.c!.was)} → ${money(x.c!.now)}`).join('; ')}.`,
                  why: 'If the selling price stays put, each sale earns less.',
                  action: 'Review list prices for the top few. At the recent selling rate the extra cost is the figure shown.',
                  value: impact, valueLabel: 'extra cost per month', ask: 'Tell me about ' + rising[0].p.item.name,
            });
      }

      // 8. Concentration
      const p90 = { from: d90, to: model.asOf, label: '' };
      const recent = select(model, p90);
      const byC = new Map<number, number>(); let all = 0; let catchAll = 0;
      for (const s of recent) { all += s.total; if (s.customer.catchAll) catchAll += s.total; else byC.set(s.customer.id, (byC.get(s.customer.id) ?? 0) + s.total); }
      const top3 = [...byC].sort((a, b) => b[1] - a[1]).slice(0, 3);
      const share = all ? (top3.reduce((a, x) => a + x[1], 0) / all) * 100 : 0;
      if (share >= 25) add({
            id: 'concentration', area: 'Customers', severity: share >= 40 ? 'important' : 'watch',
            title: `Three customers account for ${pct(share, 0)} of revenue in 90 days`,
            evidence: top3.map(([id, v]) => `${model.customers.get(id)?.name} (${shortMoney(v)})`).join(', ') + '.',
            why: 'If one of them slows down, revenue moves noticeably.',
            action: 'Keep their stock available and check on them regularly; grow other buyers so no one is critical.',
            value: top3.reduce((a, x) => a + x[1], 0), valueLabel: 'in 90 days', ask: 'Top customers by revenue in the last 90 days',
      });
      if (all && catchAll / all >= 0.3) add({
            id: 'catchall', area: 'Data quality', severity: 'watch',
            title: `${pct((catchAll / all) * 100, 0)} of 90-day revenue is on catch-all customer accounts`,
            evidence: `Walk-in and shop accounts hide who is buying, so customer analysis covers only the rest.`,
            why: 'Customer, churn and loyalty figures are blind to these sales.',
            action: 'Record the real customer at the till where you can; the planned sync can later turn repeated comment names into customers.',
            value: catchAll, valueLabel: 'unattributed in 90 days',
      });

      // 9. Data health
      const yesterday = addDays(model.today, -1);
      if (model.lastSaleDay < yesterday) add({ id: 'stale', area: 'Data quality', severity: 'urgent', title: `Sales data stops at ${formatDay(model.lastSaleDay)}`, evidence: 'No sales are recorded after that date.', why: 'If the shop traded since then, the sync has stopped and every figure here is behind.', action: 'Check the POS sync job.', value: 0, valueLabel: '' });
      const unpaid = model.sales.filter((s) => s.total - s.payments.reduce((a, p) => a + p.amount, 0) > 1);
      if (unpaid.length) add({ id: 'unpaid', area: 'Data quality', severity: 'watch', title: `${plural(unpaid.length, 'sale')} ${unpaid.length === 1 ? 'has' : 'have'} less money recorded than the invoice total`, evidence: `${money(unpaid.reduce((a, s) => a + s.total - s.payments.reduce((b, p) => b + p.amount, 0), 0))} in total, latest on ${formatDay(unpaid[unpaid.length - 1].day)}.`, why: 'Either a balance is owed or a payment was not recorded.', action: 'Check the sale and record the payment.', value: unpaid.reduce((a, s) => a + s.total - s.payments.reduce((b, p) => b + p.amount, 0), 0), valueLabel: 'unrecorded' });
      const noCost = [...model.items.values()].filter((i) => !i.adjustment && !i.inactive && i.stock > 0 && i.cost <= 0);
      if (noCost.length) add({ id: 'nocost', area: 'Data quality', severity: 'watch', title: `${plural(noCost.length, 'item')} in stock have no cost price`, evidence: noCost.slice(0, 3).map((i) => i.name).join(', ') + '.', why: 'Their profit shows as 100%, which inflates margins.', action: 'Enter the cost price.', value: 0, valueLabel: '' });
      if (model.lastReceiptDay && model.lastReceiptDay < addDays(model.asOf, -14)) add({ id: 'receipts', area: 'Data quality', severity: 'watch', title: `Purchase receipts were last imported up to ${formatDay(model.lastReceiptDay)}`, evidence: 'Newer purchases are not in the data.', why: 'Cost-change and purchase analysis cannot see them.', action: 'Import the latest receivings report.', value: 0, valueLabel: '' });

      return out.sort((a, b) => SEV[a.severity] - SEV[b.severity] || b.value - a.value);
}
export { allTime };
