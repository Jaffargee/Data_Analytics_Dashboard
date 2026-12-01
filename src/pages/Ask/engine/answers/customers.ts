import { addDays, formatDay } from '@/pages/TimeSeries/utils/series';
import { customerStates, lapsedList } from '../customers';
import { groupBy } from '../query';
import type { Answer, Block } from '../types';
import { money, pct, plural, shortMoney } from '../text';
import { emptyAnswer, sharedCaveats, type Ctx } from './common';

export function lapsed(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const states = customerStates(model);
      const list = lapsedList(states);
      const customers = intent.filters.customerTypes;
      const rows = customers ? list.filter((c) => customers.has(c.customer.type)) : list;
      if (!rows.length) return emptyAnswer('Customers who stopped buying', intent, 'No regular named customer is far past their usual buying gap right now.', ['What should I do now?']);
      const monthly = rows.reduce((a, c) => a + c.monthlyValue, 0);
      const blocks: Block[] = [{
            type: 'table', heading: 'Regular customers gone quiet',
            columns: [{ label: 'Customer', kind: 'text' }, { label: 'Type', kind: 'text' }, { label: 'Days quiet', kind: 'count' }, { label: 'Usually buys every', kind: 'count' }, { label: 'Last purchase', kind: 'text' }, { label: 'Lifetime revenue', kind: 'money' }, { label: 'Typical per month', kind: 'money' }],
            rows: rows.slice(0, 20).map((c) => [c.customer.name, c.customer.type.replace('_', ' '), c.daysQuiet, c.usualGap === null ? null : Math.round(c.usualGap), formatDay(c.lastDay), c.revenue, c.monthlyValue]),
            asks: rows.slice(0, 20).map((c) => `Tell me about ${c.customer.name}`),
      }];
      return {
            title: 'Customers who stopped buying',
            understood: ['A customer is listed when they bought on at least 4 separate days, and have been quiet for at least 3 weeks and twice their usual gap between purchases'],
            headline: `${plural(rows.length, 'regular customer')} ${rows.length === 1 ? 'has' : 'have'} gone quiet. Together they used to spend about ${shortMoney(monthly)} a month; ${rows[0].customer.name} alone was worth about ${shortMoney(rows[0].monthlyValue)} a month and has been quiet ${rows[0].daysQuiet} days.`,
            blocks,
            method: ['Usual gap = the median number of days between a customer’s purchase days. “Typical per month” = lifetime revenue ÷ the days between first and last purchase × 30.'],
            caveats: ['Quiet does not mean lost: customers may buy elsewhere, in other seasons, or under a catch-all account (walk-in, shop) that cannot be linked to them. Catch-all accounts are excluded.', ...sharedCaveats(model, { from: model.asOf, to: model.asOf, label: '' }).filter((c) => c.includes('progress'))],
            followups: ['What should I do now?', 'Top customers by revenue', 'Why did revenue change?'],
      };
}

export function customerProfile(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const id = intent.customer!;
      const st = customerStates(model).get(id);
      const c = model.customers.get(id)!;
      if (!st) return emptyAnswer(c.name, intent, `${c.name} has no sales in the data.`);
      const sales = st.sales;
      const products = groupBy(sales, 'product').sort((a, b) => b.revenue - a.revenue).slice(0, 10);
      const months = groupBy(sales, 'month').sort((a, b) => a.key.localeCompare(b.key));
      const share = model.sales.reduce((a, s) => a + s.total, 0);
      const methods = groupBy(sales, 'method').sort((a, b) => b.revenue - a.revenue);
      const status = st.usualGap !== null ? (st.daysQuiet >= Math.max(21, st.usualGap * 2) ? `quiet for ${st.daysQuiet} days against a usual gap of ${Math.round(st.usualGap)}, so worth a call` : `buying about every ${Math.round(st.usualGap)} days, last ${st.daysQuiet} days ago`) : `last bought ${st.daysQuiet} days ago`;
      return {
            title: c.name,
            understood: [`Customer: ${c.name} (${c.type.replace('_', ' ').toLowerCase()}${c.status ? `, ${c.status.toLowerCase()}` : ''})`, 'All history, not limited by the period'],
            headline: `${c.name} has spent ${money(st.revenue)} over ${plural(st.visits, 'purchase day')} (${pct((st.revenue / share) * 100)} of all revenue) and is ${status}.`,
            blocks: [
                  { type: 'kpis', items: [{ label: 'Revenue', value: money(st.revenue) }, { label: 'Gross profit', value: money(st.profit) }, { label: 'Margin', value: pct(st.revenue ? (st.profit / st.revenue) * 100 : null) }, { label: 'Purchase days', value: String(st.visits) }, { label: 'Days quiet', value: String(st.daysQuiet) }, { label: 'First purchase', value: formatDay(st.firstDay, { day: 'numeric', month: 'short' }) }] },
                  { type: 'chart', heading: 'Spending by month', chart: { type: 'bar', kind: 'money', labels: months.map((m) => m.name), series: [{ name: 'Revenue', data: months.map((m) => m.revenue) }] } },
                  { type: 'table', heading: 'What they buy', columns: [{ label: 'Product', kind: 'text' }, { label: 'Revenue', kind: 'money' }, { label: 'Items', kind: 'count' }, { label: 'Margin', kind: 'percent' }], rows: products.map((g) => [g.name, g.revenue, g.units, g.margin]), asks: products.map((g) => `Tell me about ${g.name}`) },
                  { type: 'table', heading: 'How they pay', columns: [{ label: 'Method', kind: 'text' }, { label: 'Amount', kind: 'money' }], rows: methods.map((g) => [g.name, g.revenue]) },
            ],
            method: ['Built from every sale recorded under this customer.'],
            caveats: ['Sales rung up under a catch-all account (walk-in, shop) cannot be linked to this customer, so true spending may be higher.'],
            followups: ['Which customers stopped buying?', 'Top customers by revenue'],
      };
}
