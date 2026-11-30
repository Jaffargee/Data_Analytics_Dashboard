// Pure maths for one day's transactions. No React, no Supabase.

/** Accounts that collect many different buyers under one POS customer. */
export const CATCH_ALL_IDS = new Set([22, 23, 24]);
/** Bookkeeping lines that are not products. */
export const ADJUSTMENT_ITEMS = new Set(['Discount', 'Store Account Payment']);
export const TIERS = ['ENTRY', 'CORE', 'MID', 'PREMIUM', 'LUXURY', 'ULTRA', 'UNTIERED'] as const;

export interface Line {
      item_id: number;
      name: string;
      category: string | null;
      tier: string | null;
      qty: number;
      total: number;
      profit: number;
}

export interface Sale {
      sale_id: number;
      time: string;
      customer_id: number;
      customer: string;
      customer_type: string | null;
      first_day: string;
      salesperson: string | null;
      comment: string | null;
      total: number;
      /** Amount paid per bank account name. A sale can be split across several. */
      payments: Record<string, number>;
      lines: Line[];
}

const METHOD_LABELS: Record<string, string> = {
      'ACCESS BANK': 'Access',
      'MONIEPOINT MFB': 'Moniepoint',
      'STANBIC IBTC BANK': 'Stanbic',
      'CASH PAYMENT': 'Cash',
};
export const methodLabel = (method: string) => METHOD_LABELS[method] ?? method;
export const METHOD_KEYS = Object.keys(METHOD_LABELS);

const sum = <T,>(rows: T[], get: (row: T) => number) => rows.reduce((total, row) => total + get(row), 0);
const share = (part: number, whole: number) => (whole ? (part / whole) * 100 : null);

export const productLines = (sale: Sale) => sale.lines.filter((l) => !ADJUSTMENT_ITEMS.has(l.name));
export const saleUnits = (sale: Sale) => sum(productLines(sale), (l) => Math.max(l.qty, 0));
export const saleProfit = (sale: Sale) => sum(sale.lines, (l) => l.profit);

/** Sales with any payment through the method. null means every sale. */
export const filterByMethod = (sales: Sale[], method: string | null) =>
      method === null ? sales : sales.filter((s) => method in s.payments);

export function methodSummary(sales: Sale[]) {
      const rows = new Map<string, { method: string; amount: number; sales: number; split: number }>();
      for (const sale of sales) {
            const methods = Object.entries(sale.payments);
            for (const [method, amount] of methods) {
                  const row = rows.get(method) ?? { method, amount: 0, sales: 0, split: 0 };
                  row.amount += amount;
                  row.sales += 1;
                  if (methods.length > 1) row.split += 1;
                  rows.set(method, row);
            }
      }
      const total = sum([...rows.values()], (r) => r.amount);
      return [...rows.values()]
            .map((r) => ({ ...r, share: share(r.amount, total) }))
            .sort((a, b) => b.amount - a.amount);
}

export function productStats(sales: Sale[]) {
      const rows = new Map<number, {
            id: number; name: string; category: string; tier: string;
            units: number; returned: number; revenue: number; profit: number; saleIds: Set<number>; buyers: Set<number>;
      }>();
      for (const sale of sales) {
            for (const line of productLines(sale)) {
                  const row = rows.get(line.item_id) ?? {
                        id: line.item_id, name: line.name, category: line.category ?? '—', tier: line.tier ?? 'UNTIERED',
                        units: 0, returned: 0, revenue: 0, profit: 0, saleIds: new Set<number>(), buyers: new Set<number>(),
                  };
                  row.units += Math.max(line.qty, 0);
                  row.returned += Math.max(-line.qty, 0);
                  row.revenue += line.total;
                  row.profit += line.profit;
                  row.saleIds.add(sale.sale_id);
                  row.buyers.add(sale.customer_id);
                  rows.set(line.item_id, row);
            }
      }
      const total = sum([...rows.values()], (r) => r.revenue);
      return [...rows.values()]
            .map(({ saleIds, buyers, ...r }) => ({
                  ...r, sales: saleIds.size, customers: buyers.size,
                  share: share(r.revenue, total), margin: share(r.profit, r.revenue),
            }))
            .sort((a, b) => b.revenue - a.revenue);
}

export function customerStats(sales: Sale[], day: string) {
      const groups = new Map<number, Sale[]>();
      for (const sale of sales) groups.set(sale.customer_id, [...(groups.get(sale.customer_id) ?? []), sale]);
      const total = sum(sales, (s) => s.total);
      return [...groups].map(([id, own]) => {
            const revenue = sum(own, (s) => s.total);
            const profit = sum(own, saleProfit);
            const catchAll = CATCH_ALL_IDS.has(id);
            return {
                  id,
                  name: own[0].customer,
                  type: own[0].customer_type ?? '—',
                  catchAll,
                  isNew: !catchAll && own[0].first_day === day,
                  sales: own.length,
                  units: sum(own, saleUnits),
                  revenue,
                  profit,
                  margin: share(profit, revenue),
                  avgSale: revenue / own.length,
                  share: share(revenue, total),
                  topProduct: productStats(own)[0]?.name ?? '—',
                  methods: methodSummary(own).map((m) => methodLabel(m.method)).join(', '),
            };
      }).sort((a, b) => b.revenue - a.revenue);
}

export function hourlyRevenue(sales: Sale[]) {
      const hours = new Map<number, { revenue: number; sales: number }>();
      for (const sale of sales) {
            const hour = Number(sale.time.slice(0, 2));
            const row = hours.get(hour) ?? { revenue: 0, sales: 0 };
            row.revenue += sale.total;
            row.sales += 1;
            hours.set(hour, row);
      }
      return [...hours].sort((a, b) => a[0] - b[0])
            .map(([hour, r]) => ({ bucket: hour, label: `${String(hour).padStart(2, '0')}:00`, revenue: r.revenue, sales_count: r.sales }));
}

export function daySummary(sales: Sale[]) {
      const revenue = sum(sales, (s) => s.total);
      const profit = sum(sales, saleProfit);
      return {
            sales: sales.length,
            revenue,
            profit,
            margin: share(profit, revenue),
            units: sum(sales, saleUnits),
            avgSale: sales.length ? revenue / sales.length : null,
      };
}
