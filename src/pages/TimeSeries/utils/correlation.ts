// Day-level correlations. A correlation says two things move together, not that one causes the other.
import { mean } from './series';
import { METHOD_KEYS, TIERS, methodLabel } from './day';
import type { DayFeatures } from './drivers';

export interface Variable {
      key: string;
      label: string;
      /** Variables sharing a part are linked by their own formulas. */
      parts: string[];
      get: (r: DayFeatures) => number | null;
}

const per = (a: number, b: number) => (b ? a / b : null);
const pct = (a: number, b: number) => (b ? (a / b) * 100 : null);
const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export const VARIABLES: Variable[] = [
      { key: 'revenue', label: 'Revenue', parts: ['revenue'], get: (r) => r.revenue },
      { key: 'gross_profit', label: 'Gross profit', parts: ['revenue', 'profit'], get: (r) => r.gross_profit },
      { key: 'margin', label: 'Margin %', parts: ['revenue', 'profit'], get: (r) => pct(r.gross_profit, r.revenue) },
      { key: 'sales', label: 'Number of sales', parts: ['sales'], get: (r) => r.sales_count },
      { key: 'units', label: 'Items sold', parts: ['units'], get: (r) => r.units },
      { key: 'avg_sale', label: 'Average sale', parts: ['revenue', 'sales'], get: (r) => per(r.revenue, r.sales_count) },
      { key: 'items_per_sale', label: 'Items per sale', parts: ['units', 'sales'], get: (r) => per(r.units, r.sales_count) },
      { key: 'per_item', label: 'Revenue per item', parts: ['revenue', 'units'], get: (r) => per(r.revenue, r.units) },
      { key: 'largest', label: 'Largest sale %', parts: ['revenue', 'largest'], get: (r) => pct(r.largest_sale, r.revenue) },
      { key: 'customers', label: 'Named customers', parts: ['customers'], get: (r) => r.named_customers },
      { key: 'new_customers', label: 'New customers', parts: ['customers'], get: (r) => r.new_customers },
      { key: 'catch_all', label: 'Catch-all revenue %', parts: ['catch_all'], get: (r) => pct(r.catch_all_revenue, r.revenue) },
      { key: 'discounts', label: 'Discounts given', parts: ['discounts'], get: (r) => r.discount_lines },
      { key: 'returns', label: 'Items returned', parts: ['returns'], get: (r) => r.returned_units },
      ...TIERS.filter((t) => t !== 'UNTIERED').map((tier): Variable => ({
            key: `tier_${tier}`, label: `${titleCase(tier)} tier %`, parts: ['tier_share'],
            get: (r) => pct(r.tiers[tier]?.revenue ?? 0, r.product_revenue),
      })),
      ...METHOD_KEYS.map((method): Variable => ({
            key: `pay_${method}`, label: `${methodLabel(method)} %`, parts: ['payment_share'],
            get: (r) => pct(r.payments[method] ?? 0, Object.values(r.payments).reduce((a, b) => a + b, 0)),
      })),
];

export const linkedByFormula = (a: Variable, b: Variable) => a.parts.some((p) => b.parts.includes(p));

export function pearson(x: number[], y: number[]): number | null {
      if (x.length < 3 || x.length !== y.length) return null;
      const mx = mean(x)!;
      const my = mean(y)!;
      let xy = 0; let xx = 0; let yy = 0;
      for (let i = 0; i < x.length; i++) {
            const dx = x[i] - mx;
            const dy = y[i] - my;
            xy += dx * dy; xx += dx * dx; yy += dy * dy;
      }
      return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

/** Average ranks, so ties are shared fairly. */
export function ranks(values: number[]): number[] {
      const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
      const out = new Array<number>(values.length);
      for (let i = 0; i < order.length;) {
            let j = i;
            while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
            for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 + 1;
            i = j + 1;
      }
      return out;
}

export type Method = 'spearman' | 'pearson';

export function pairValues(rows: DayFeatures[], a: Variable, b: Variable) {
      return rows.flatMap((r) => {
            const x = a.get(r);
            const y = b.get(r);
            return x === null || y === null ? [] : [{ day: r.day, x, y }];
      });
}

export function correlate(rows: DayFeatures[], a: Variable, b: Variable, method: Method) {
      const points = pairValues(rows, a, b);
      const x = points.map((p) => p.x);
      const y = points.map((p) => p.y);
      const r = method === 'pearson' ? pearson(x, y) : pearson(ranks(x), ranks(y));
      return { r, n: points.length };
}

/** Approximate size |r| must reach to stand out from chance at about 95% confidence. */
export const noiseFloor = (n: number) => (n > 3 ? Math.min(1, 1.96 / Math.sqrt(n - 1)) : 1);

export function strength(r: number, n: number): string {
      const size = Math.abs(r);
      if (size < noiseFloor(n)) return 'could be chance';
      return `${size >= 0.6 ? 'strong' : size >= 0.4 ? 'moderate' : 'weak'} ${r > 0 ? 'positive' : 'negative'}`;
}

/**
 * Per tier: days on top, share of the revenue swings (cov(tier, total) / var(total), sums to 100%),
 * and whether strong days for the tier are also strong days for everything else.
 */
export function tierInfluence(rows: DayFeatures[]) {
      const present = TIERS.filter((t) => rows.some((r) => r.tiers[t]));
      const totals = rows.map((r) => present.reduce((a, t) => a + (r.tiers[t]?.revenue ?? 0), 0));
      const mt = mean(totals) ?? 0;
      const variance = totals.reduce((a, v) => a + (v - mt) ** 2, 0);

      return present.map((tier) => {
            const own = rows.map((r) => r.tiers[tier]?.revenue ?? 0);
            const mo = mean(own) ?? 0;
            const rest = totals.map((t, i) => t - own[i]);
            return {
                  tier,
                  daysOnTop: rows.filter((r) => present.every((t) => (r.tiers[t]?.revenue ?? 0) <= (r.tiers[tier]?.revenue ?? 0))).length,
                  revenueShare: totals.reduce((a, b) => a + b, 0) ? (own.reduce((a, b) => a + b, 0) / totals.reduce((a, b) => a + b, 0)) * 100 : null,
                  swingShare: variance ? (own.reduce((a, v, i) => a + (v - mo) * (totals[i] - mt), 0) / variance) * 100 : null,
                  withRest: pearson(ranks(own), ranks(rest)),
            };
      });
}
