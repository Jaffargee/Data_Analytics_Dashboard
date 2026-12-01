// Per-product demand, stock cover and price/cost position.
import { addDays, median } from '@/pages/TimeSeries/utils/series';
import type { Item, Line, Model, Receipt } from './model';
import { daysBetween } from './query';

export interface ProductState {
      item: Item;
      units28: number;
      units90: number;
      unitsAll: number;
      revenue28: number;
      revenueAll: number;
      profitAll: number;
      /** Blended recent units per day: half last 28 days, half last 90. */
      rate: number;
      /** Days the current stock lasts at that rate; null when it is not selling. */
      cover: number | null;
      lastSold: string | null;
      daysSinceSale: number | null;
      firstSeen: string;
      age: number;
      /** Number of sales in the last 90 days that included it. */
      invoices90: number;
      avgPrice28: number | null;
      stockCost: number;
      receipts: Receipt[];
      lines: Line[];
}

export function productStates(model: Model): Map<number, ProductState> {
      const d28 = addDays(model.asOf, -27);
      const d90 = addDays(model.asOf, -89);
      const lines = new Map<number, Line[]>();
      for (const s of model.sales) for (const l of s.lines) {
            let a = lines.get(l.item.id);
            if (!a) lines.set(l.item.id, (a = []));
            a.push(l);
      }
      const receipts = new Map<number, Receipt[]>();
      for (const r of model.receipts) {
            let a = receipts.get(r.item.id);
            if (!a) receipts.set(r.item.id, (a = []));
            a.push(r);
      }

      const out = new Map<number, ProductState>();
      for (const item of model.items.values()) {
            if (item.adjustment) continue;
            const own = lines.get(item.id) ?? [];
            const got = receipts.get(item.id) ?? [];
            let units28 = 0; let units90 = 0; let unitsAll = 0; let revenue28 = 0; let revenueAll = 0; let profitAll = 0; let sold28 = 0;
            let lastSold: string | null = null;
            const invoices = new Set<number>();
            for (const l of own) {
                  unitsAll += l.qty; revenueAll += l.total; profitAll += l.profit;
                  if (l.qty > 0 && (!lastSold || l.sale.day > lastSold)) lastSold = l.sale.day;
                  if (l.sale.day > model.asOf) continue;
                  if (l.sale.day >= d90) { units90 += l.qty; if (l.qty > 0) invoices.add(l.sale.id); }
                  if (l.sale.day >= d28) { units28 += l.qty; revenue28 += l.total; if (l.qty > 0) sold28 += l.qty; }
            }
            const firsts = [own[0]?.sale.day, got[0]?.day].filter(Boolean) as string[];
            const firstSeen = firsts.length ? firsts.sort()[0] : model.asOf;
            const start = firstSeen > model.firstDay ? firstSeen : model.firstDay;
            const age = Math.max(1, daysBetween(start, model.asOf));
            // A new product is measured over the days it has existed, with a 14-day floor.
            const per = (units: number, window: number) => Math.max(units, 0) / Math.max(14, Math.min(window, age));
            const rate = (per(units28, 28) + per(units90, 90)) / 2;
            const sell28 = own.filter((l) => l.qty > 0 && l.sale.day >= d28);
            out.set(item.id, {
                  item, units28, units90, unitsAll, revenue28, revenueAll, profitAll, rate,
                  cover: rate > 0 ? Math.max(item.stock, 0) / rate : null,
                  lastSold,
                  daysSinceSale: lastSold ? daysBetween(lastSold, model.asOf) - 1 : null,
                  firstSeen, age, invoices90: invoices.size,
                  avgPrice28: sold28 > 0 ? sell28.reduce((a, l) => a + l.total, 0) / sold28 : null,
                  stockCost: Math.max(item.stock, 0) * item.cost,
                  receipts: got, lines: own,
            });
      }
      return out;
}

export const REORDER_COVER_DAYS = 14;
export const DEAD_DAYS = 60;
export const OVERSTOCK_COVER_DAYS = 180;
export const TARGET_COVER_DAYS = 90;
export const REORDER_TARGET_DAYS = 30;

/** Selling often enough that a stock-out would cost real sales. */
export const reorderList = (states: Map<number, ProductState>) =>
      [...states.values()]
            .filter((p) => !p.item.inactive && p.invoices90 >= 5 && p.units28 > 0 && p.cover !== null && p.cover < REORDER_COVER_DAYS)
            .map((p) => {
                  const price = p.avgPrice28 ?? p.item.price;
                  return { ...p, weeklyRevenueAtRisk: p.rate * 7 * price, suggestedUnits: Math.max(0, Math.ceil(p.rate * REORDER_TARGET_DAYS - Math.max(p.item.stock, 0))) };
            })
            .sort((a, b) => b.weeklyRevenueAtRisk - a.weeklyRevenueAtRisk);

export const deadList = (states: Map<number, ProductState>) =>
      [...states.values()]
            .filter((p) => p.item.stock > 0 && p.age >= DEAD_DAYS && (p.daysSinceSale === null || p.daysSinceSale >= DEAD_DAYS))
            .sort((a, b) => b.stockCost - a.stockCost);

export const overstockList = (states: Map<number, ProductState>) =>
      [...states.values()]
            .filter((p) => p.item.stock > 0 && p.age >= DEAD_DAYS && p.cover !== null && p.cover > OVERSTOCK_COVER_DAYS && (p.daysSinceSale ?? 1e9) < DEAD_DAYS)
            .map((p) => ({ ...p, excessUnits: Math.floor(p.item.stock - p.rate * TARGET_COVER_DAYS), excessCost: Math.max(0, p.item.stock - p.rate * TARGET_COVER_DAYS) * p.item.cost }))
            .sort((a, b) => b.excessCost - a.excessCost);

/** Cost on the latest receipt compared with the one before it that had a different cost. */
export function costChange(state: ProductState) {
      const got = state.receipts.filter((r) => r.qty > 0 && r.cost > 0);
      if (got.length < 2) return null;
      const latest = got[got.length - 1];
      for (let i = got.length - 2; i >= 0; i--) {
            if (got[i].cost !== latest.cost) return { was: got[i].cost, now: latest.cost, since: latest.day, pct: ((latest.cost - got[i].cost) / got[i].cost) * 100 };
      }
      return null;
}

/**
 * What happened at each selling price. Observational: price was not set at random,
 * so a difference in volume is not proof that price caused it.
 */
export function pricePoints(state: ProductState) {
      const map = new Map<number, { price: number; units: number; revenue: number; profit: number; days: Set<string>; sales: Set<number>; qty: number[] }>();
      for (const l of state.lines) {
            if (l.qty <= 0 || l.unitPrice <= 0) continue;
            let e = map.get(l.unitPrice);
            if (!e) map.set(l.unitPrice, (e = { price: l.unitPrice, units: 0, revenue: 0, profit: 0, days: new Set(), sales: new Set(), qty: [] }));
            e.units += l.qty; e.revenue += l.total; e.profit += l.profit; e.days.add(l.sale.day); e.sales.add(l.sale.id); e.qty.push(l.qty);
      }
      return [...map.values()]
            .map((e) => ({ price: e.price, units: e.units, sales: e.sales.size, days: e.days.size, typicalQty: median(e.qty)!, unitProfit: e.units ? e.profit / e.units : 0 }))
            .sort((a, b) => b.units - a.units);
}
