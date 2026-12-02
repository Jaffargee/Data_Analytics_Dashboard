// Per-customer history and who has gone quiet.
import { addDays, median } from '@/pages/TimeSeries/utils/series';
import type { Customer, Model, Sale } from './model';
import { daysBetween } from './query';

export interface CustomerState {
      customer: Customer;
      sales: Sale[];
      revenue: number;
      profit: number;
      visits: number;
      firstDay: string;
      lastDay: string;
      daysQuiet: number;
      /** Median days between purchase days; null with fewer than 4 purchase days. */
      usualGap: number | null;
      /** Average spend per 30 days between the first and last purchase. */
      monthlyValue: number;
      revenue90: number;
}

export function customerStates(model: Model): Map<number, CustomerState> {
      const bySales = new Map<number, Sale[]>();
      for (const s of model.sales) {
            let a = bySales.get(s.customer.id);
            if (!a) bySales.set(s.customer.id, (a = []));
            a.push(s);
      }
      const d90 = addDays(model.asOf, -89);
      const out = new Map<number, CustomerState>();
      for (const [id, sales] of bySales) {
            const days = [...new Set(sales.map((s) => s.day))];
            const gaps = days.slice(1).map((d, i) => daysBetween(days[i], d) - 1);
            const revenue = sales.reduce((a, s) => a + s.total, 0);
            const first = days[0];
            const last = days[days.length - 1];
            out.set(id, {
                  customer: sales[0].customer, sales, revenue,
                  profit: sales.reduce((a, s) => a + s.lines.reduce((b, l) => b + l.profit, 0), 0),
                  visits: days.length, firstDay: first, lastDay: last,
                  daysQuiet: Math.max(0, daysBetween(last, model.asOf) - 1),
                  usualGap: days.length >= 4 ? median(gaps) : null,
                  monthlyValue: (revenue / Math.max(30, daysBetween(first, last))) * 30,
                  revenue90: sales.filter((s) => s.day >= d90).reduce((a, s) => a + s.total, 0),
            });
      }
      return out;
}

export const MIN_QUIET_DAYS = 21;

/** Regular named buyers who are now far past their usual gap between purchases. */
export const lapsedList = (states: Map<number, CustomerState>) =>
      [...states.values()]
            .filter((c) => !c.customer.catchAll && c.usualGap !== null && c.daysQuiet >= Math.max(MIN_QUIET_DAYS, c.usualGap * 2))
            .sort((a, b) => b.monthlyValue - a.monthlyValue);
