// Periods, filters, measures and grouping. Every figure in an answer comes through here.
import { addDays, formatDay } from '@/pages/TimeSeries/utils/series';
import { methodLabel } from '@/pages/TimeSeries/utils/day';
import type { Line, Model, Sale } from './model';

export interface Period { from: string; to: string; label: string }

export interface Filters {
      itemIds?: Set<number>;
      categories?: Set<string>;
      tiers?: Set<string>;
      customerIds?: Set<number>;
      customerTypes?: Set<string>;
      methods?: Set<string>;
      salespeople?: Set<string>;
      weekdays?: Set<number>;
}

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

export function eachDay(from: string, to: string) {
      const out: string[] = [];
      for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
      return out;
}

export const rangeLabel = (from: string, to: string) =>
      from === to ? formatDay(from) : `${formatDay(from, { day: 'numeric', month: 'short' })} – ${formatDay(to)}`;

export const lastDays = (model: Model, n: number): Period => {
      const from = addDays(model.asOf, -(n - 1));
      return { from, to: model.asOf, label: `last ${n} days (${rangeLabel(from, model.asOf)})` };
};

export const allTime = (model: Model): Period => ({ from: model.firstDay, to: model.lastSaleDay, label: `all data (${rangeLabel(model.firstDay, model.lastSaleDay)})` });

export const monthStart = (ymd: string) => `${ymd.slice(0, 7)}-01`;
export const monthEnd = (ymd: string) => {
      const [y, m] = ymd.split('-').map(Number);
      return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/** The period of the same shape just before: previous month for a month, otherwise the same number of days. */
export function previousPeriod(period: Period): Period {
      if (period.from === monthStart(period.from) && period.to.slice(0, 7) === period.from.slice(0, 7)) {
            const end = addDays(period.from, -1);
            const from = monthStart(end);
            const complete = period.to === monthEnd(period.to);
            const sameSpan = addDays(from, daysBetween(period.from, period.to) - 1);
            const to = complete || sameSpan > end ? end : sameSpan;
            return { from, to, label: rangeLabel(from, to) };
      }
      const to = addDays(period.from, -1);
      const from = addDays(to, -(daysBetween(period.from, period.to) - 1));
      return { from, to, label: rangeLabel(from, to) };
}

/** A comparison is only fair when the data covers the whole earlier period. */
export const covered = (model: Model, period: Period) => period.from >= model.firstDay;

export const isLineFilter = (f: Filters) => Boolean(f.itemIds || f.categories || f.tiers);

export function lineMatches(line: Line, f: Filters) {
      if (isLineFilter(f) && line.item.adjustment) return false;
      return (!f.itemIds || f.itemIds.has(line.item.id))
            && (!f.categories || f.categories.has(line.item.category))
            && (!f.tiers || f.tiers.has(line.item.tier));
}

export function saleMatches(sale: Sale, f: Filters) {
      return (!f.customerIds || f.customerIds.has(sale.customer.id))
            && (!f.customerTypes || f.customerTypes.has(sale.customer.type))
            && (!f.methods || sale.payments.some((p) => f.methods!.has(p.method)))
            && (!f.salespeople || f.salespeople.has(sale.salesperson))
            && (!f.weekdays || f.weekdays.has(sale.weekday))
            && (!isLineFilter(f) || sale.lines.some((l) => lineMatches(l, f)));
}

// Sales are sorted by day, so a period is a contiguous slice.
function lowerBound(sales: Sale[], day: string) {
      let lo = 0; let hi = sales.length;
      while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (sales[mid].day < day) lo = mid + 1; else hi = mid;
      }
      return lo;
}

export function select(model: Model, period: Period, filters: Filters = {}): Sale[] {
      const slice = model.sales.slice(lowerBound(model.sales, period.from), lowerBound(model.sales, addDays(period.to, 1)));
      return slice.filter((s) => saleMatches(s, filters));
}

export interface Totals {
      revenue: number;
      profit: number;
      /** Null when there is no revenue. */
      margin: number | null;
      units: number;
      returnedUnits: number;
      sales: number;
      avgSale: number | null;
      itemsPerSale: number | null;
      customers: number;
      newCustomers: number;
      discounts: number;
      tradingDays: number;
}

/**
 * Without a product filter, revenue is the invoice total (as the other pages report it).
 * With one, it is the matching line items only.
 */
export function totals(sales: Sale[], filters: Filters = {}, period?: Period): Totals {
      const byLine = isLineFilter(filters);
      let revenue = 0; let profit = 0; let units = 0; let returnedUnits = 0; let discounts = 0;
      const customers = new Set<number>(); const fresh = new Set<number>(); const days = new Set<string>();
      for (const sale of sales) {
            if (!byLine) revenue += sale.total;
            for (const line of sale.lines) {
                  if (byLine && !lineMatches(line, filters)) continue;
                  if (byLine) revenue += line.total;
                  profit += line.profit;
                  if (line.item.adjustment) { if (line.total < 0) discounts -= line.total; continue; }
                  if (line.qty > 0) units += line.qty; else returnedUnits -= line.qty;
            }
            days.add(sale.day);
            if (!sale.customer.catchAll) {
                  customers.add(sale.customer.id);
                  if (period && sale.customer.firstDay && sale.customer.firstDay >= period.from) fresh.add(sale.customer.id);
            }
      }
      return {
            revenue, profit, margin: revenue > 0 ? (profit / revenue) * 100 : null, units, returnedUnits,
            sales: sales.length, avgSale: sales.length ? revenue / sales.length : null,
            itemsPerSale: sales.length ? units / sales.length : null,
            customers: customers.size, newCustomers: fresh.size, discounts, tradingDays: days.size,
      };
}

export type Dimension = 'product' | 'category' | 'tier' | 'customer' | 'customerType' | 'method' | 'salesperson' | 'weekday' | 'hour' | 'day' | 'week' | 'month';

export const DIMENSION_LABELS: Record<Dimension, string> = {
      product: 'Product', category: 'Category', tier: 'Price tier', customer: 'Customer', customerType: 'Customer type',
      method: 'Payment method', salesperson: 'Salesperson', weekday: 'Weekday', hour: 'Hour', day: 'Day', week: 'Week', month: 'Month',
};

export interface Group {
      key: string;
      name: string;
      revenue: number;
      profit: number;
      margin: number | null;
      units: number;
      sales: number;
      customers: number;
}

const weekStart = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

function saleKey(sale: Sale, dim: Dimension): [string, string] {
      switch (dim) {
            case 'customer': return [String(sale.customer.id), sale.customer.name + (sale.customer.catchAll ? ' (catch-all)' : '')];
            case 'customerType': return [sale.customer.type, sale.customer.type.replace('_', ' ')];
            case 'salesperson': return [sale.salesperson, sale.salesperson];
            case 'weekday': return [String(sale.weekday), WEEKDAY_NAMES[sale.weekday]];
            case 'hour': { const h = Math.floor(sale.minute / 60); return [String(h).padStart(2, '0'), `${String(h).padStart(2, '0')}:00`]; }
            case 'day': return [sale.day, formatDay(sale.day)];
            case 'week': { const w = weekStart(sale.day); return [w, `Week of ${formatDay(w, { day: 'numeric', month: 'short' })}`]; }
            case 'month': return [sale.day.slice(0, 7), formatDay(`${sale.day.slice(0, 7)}-01`, { month: 'short', year: 'numeric' })];
            default: return ['', ''];
      }
}

/**
 * Group matching sales by a dimension. Product, category and tier use line items.
 * Payment method uses money received per method, so a split sale is divided correctly.
 */
export function groupBy(sales: Sale[], dim: Dimension, filters: Filters = {}): Group[] {
      const map = new Map<string, { g: Group; sales: Set<number>; customers: Set<number> }>();
      const get = (key: string, name: string) => {
            let e = map.get(key);
            if (!e) {
                  e = { g: { key, name, revenue: 0, profit: 0, margin: null, units: 0, sales: 0, customers: 0 }, sales: new Set(), customers: new Set() };
                  map.set(key, e);
            }
            return e;
      };
      const add = (key: string, name: string, sale: Sale, revenue: number, profit: number, units: number) => {
            const e = get(key, name);
            e.g.revenue += revenue; e.g.profit += profit; e.g.units += units;
            e.sales.add(sale.id);
            if (!sale.customer.catchAll) e.customers.add(sale.customer.id);
      };
      const byLine = isLineFilter(filters);

      for (const sale of sales) {
            const lines = byLine ? sale.lines.filter((l) => lineMatches(l, filters)) : sale.lines;
            if (dim === 'product' || dim === 'category' || dim === 'tier') {
                  for (const l of lines) {
                        if (l.item.adjustment) continue;
                        const [key, name] = dim === 'product' ? [String(l.item.id), l.item.name] : dim === 'category' ? [l.item.category, l.item.category] : [l.item.tier, l.item.tier];
                        add(key, name, sale, l.total, l.profit, Math.max(l.qty, 0));
                  }
                  continue;
            }
            const profit = lines.reduce((a, l) => a + l.profit, 0);
            const units = lines.reduce((a, l) => a + (l.item.adjustment ? 0 : Math.max(l.qty, 0)), 0);
            const revenue = byLine ? lines.reduce((a, l) => a + l.total, 0) : sale.total;
            if (dim === 'method') {
                  // Profit and units cannot be split across methods, so they are left at zero here.
                  for (const p of sale.payments) {
                        if (filters.methods && !filters.methods.has(p.method)) continue;
                        add(p.method, methodLabel(p.method), sale, byLine && sale.total ? (p.amount * revenue) / sale.total : p.amount, 0, 0);
                  }
                  continue;
            }
            const [key, name] = saleKey(sale, dim);
            add(key, name, sale, revenue, profit, units);
      }

      return [...map.values()].map(({ g, sales: s, customers }) => ({ ...g, sales: s.size, customers: customers.size, margin: g.revenue > 0 ? (g.profit / g.revenue) * 100 : null }));
}

export const pctChange = (now: number | null, was: number | null) =>
      now === null || was === null || was === 0 ? null : ((now - was) / Math.abs(was)) * 100;
