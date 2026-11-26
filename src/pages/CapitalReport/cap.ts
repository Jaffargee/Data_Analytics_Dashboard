/**
 * Capital Allocation Profile (CAP) rules. This is the only place the codes are decided.
 * Code order: Capital - Margin - Frequency - Recovery.
 */
import type { RawProduct } from './types';

export const RULE_VERSION = 'cap-v1';
/** Products with less history than this are flagged as too new to judge. */
export const NEW_PRODUCT_DAYS = 60;

export type Level = 'L' | 'M' | 'H';
export type Speed = 'F' | 'M' | 'S';

export interface CapProduct extends RawProduct {
      grossProfit: number;
      grossProfitReceipt: number;
      margin: number | null;
      marginReceipt: number | null;
      avgCapital: number;
      invoicesPerMonth: number;
      turnover: number | null;
      dio: number | null;
      productivity: number | null;
      sellThrough: number | null;
      isNew: boolean;
      capital: Level;
      marginBand: Level;
      frequency: Level;
      recovery: Speed;
      code: string;
      action: string;
}

const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

/** Splits values into catalogue thirds. Equal values share an average rank, so they share a band. */
export function thirds<T extends string>(values: number[], labels: readonly [T, T, T]): T[] {
      const sorted = [...values].sort((a, b) => a - b);
      const first = new Map<number, number>();
      const last = new Map<number, number>();
      sorted.forEach((v, i) => {
            if (!first.has(v)) first.set(v, i + 1);
            last.set(v, i + 1);
      });
      const n = sorted.length;
      return values.map((v) => {
            const pct = (first.get(v)! + last.get(v)!) / 2 / n;
            return pct <= 1 / 3 ? labels[0] : pct <= 2 / 3 ? labels[1] : labels[2];
      });
}

function actionFor(p: Omit<CapProduct, 'action'>): string {
      if (p.units <= 0) return 'No sales: stop buying; clear stock';
      if (p.isNew) return 'Too new: review after 60 days';
      const { capital: c, marginBand: m, frequency: f, recovery: r } = p;
      if (c === 'H' && m === 'L' && r === 'S') return 'Reduce / find alternative';
      if (m === 'H' && f === 'H' && r === 'F') return 'Increase if demand supports';
      if (m === 'L' && f === 'H' && r === 'F') return 'Judge profit at scale';
      if (m === 'H' && f === 'L' && r === 'S') return 'Limit stock exposure';
      if (f === 'L' && r === 'S') return 'Restrict; check demand';
      if (f === 'H' && m !== 'L') return 'Maintain / grow carefully';
      if (c === 'H' && r === 'S') return 'Controlled; cut excess stock';
      return 'Controlled allocation';
}

/** Days the product has existed by the end date, regardless of how short the selected period is. */
export function ageInDays(firstReceipt: string | null, firstDay: string, to: string): number {
      const start = firstReceipt && firstReceipt > firstDay ? firstReceipt : firstDay;
      return Math.round((Date.parse(to) - Date.parse(start)) / 86_400_000) + 1;
}

export function classify(raw: RawProduct[], period: { first_day: string; to: string }): CapProduct[] {
      const base = raw.map((p) => {
            const grossProfit = p.revenue - p.cogs;
            const grossProfitReceipt = p.revenue - p.cogs_receipt;
            const activeDays = Math.max(p.active_days, 1);
            const avgCapital = p.value_days / activeDays;
            const turnover = ratio(p.cogs, avgCapital);
            return {
                  ...p,
                  grossProfit,
                  grossProfitReceipt,
                  margin: p.revenue > 0 ? (grossProfit / p.revenue) * 100 : null,
                  marginReceipt: p.revenue > 0 ? (grossProfitReceipt / p.revenue) * 100 : null,
                  avgCapital,
                  invoicesPerMonth: p.invoices / (activeDays / 30.44),
                  turnover,
                  dio: turnover && turnover > 0 ? activeDays / turnover : null,
                  productivity: ratio(grossProfit, avgCapital),
                  sellThrough: p.received > 0 ? Math.min((p.units / p.received) * 100, 100) : null,
                  isNew: ageInDays(p.first_receipt, period.first_day, period.to) < NEW_PRODUCT_DAYS,
            };
      });

      const levels = ['L', 'M', 'H'] as const;
      // Rounding removes floating-point noise so equal values tie.
      const round = (v: number) => Math.round(v * 1e6) / 1e6;
      const capital = thirds(base.map((p) => round(p.avgCapital)), levels);
      const frequency = thirds(base.map((p) => round(p.invoicesPerMonth)), levels);
      // Unsold stock ranks as the slowest possible recovery.
      const recovery = thirds(base.map((p) => (p.dio === null ? 1e9 : round(p.dio))), ['F', 'M', 'S'] as const);
      const soldIndex = base.map((p, i) => (p.margin === null || p.revenue <= 0 ? -1 : i)).filter((i) => i >= 0);
      const soldBands = thirds(soldIndex.map((i) => round(base[i].margin!)), levels);
      const marginBand = new Map<number, Level>(soldIndex.map((i, k) => [i, soldBands[k]]));

      return base.map((p, i) => {
            const sold = marginBand.has(i);
            const row = {
                  ...p,
                  capital: capital[i],
                  marginBand: marginBand.get(i) ?? ('L' as Level),
                  frequency: frequency[i],
                  recovery: sold ? recovery[i] : ('S' as Speed),
                  code: '',
            };
            row.code = `${row.capital}-${row.marginBand}-${row.frequency}-${row.recovery}`;
            return { ...row, action: actionFor(row) };
      });
}

export const GROUPS = {
      a: {
            label: 'A: High capital, low margin, low frequency',
            match: (p: CapProduct) => p.capital === 'H' && p.marginBand === 'L' && p.frequency === 'L',
      },
      watch: {
            label: 'Watchlist: high capital, low frequency, M/H margin',
            match: (p: CapProduct) => p.capital === 'H' && p.marginBand !== 'L' && p.frequency === 'L',
      },
      b: {
            label: 'B: Frequent, M/H capital, M/H margin',
            match: (p: CapProduct) => p.capital !== 'L' && p.marginBand !== 'L' && p.frequency === 'H',
      },
      compare: {
            label: 'Comparison: frequent, M/H capital, low margin',
            match: (p: CapProduct) => p.capital !== 'L' && p.marginBand === 'L' && p.frequency === 'H',
      },
} as const;
