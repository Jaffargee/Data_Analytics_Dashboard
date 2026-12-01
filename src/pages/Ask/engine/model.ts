// Turns the compact fn_intel_snapshot payload into linked records.
import { ADJUSTMENT_ITEMS, CATCH_ALL_IDS } from '@/pages/TimeSeries/utils/day';
import { addDays } from '@/pages/TimeSeries/utils/series';

export type Row = (string | number | boolean | null)[];

export interface Snapshot {
      version: number;
      meta: { generated_at: string; today: string; now_minute: number; receipts_imported_at: string | null };
      sales: Row[];
      lines: Row[];
      payments: Row[];
      items: Row[];
      customers: Row[];
      receipts: Row[];
      clearance_item_ids: number[];
}

export interface Item {
      id: number;
      name: string;
      category: string;
      tier: string;
      stock: number;
      cost: number;
      price: number;
      lifecycle: string;
      inactive: boolean;
      /** Discount and Store Account Payment are bookkeeping lines, not products. */
      adjustment: boolean;
}

export interface Customer {
      id: number;
      name: string;
      type: string;
      status: string;
      catchAll: boolean;
      firstDay: string | null;
}

export interface Line {
      sale: Sale;
      item: Item;
      qty: number;
      total: number;
      profit: number;
      unitPrice: number;
      cost: number;
}

export interface Sale {
      id: number;
      day: string;
      minute: number;
      /** 0 = Sunday. */
      weekday: number;
      customer: Customer;
      salesperson: string;
      total: number;
      comment: string | null;
      lines: Line[];
      payments: { method: string; amount: number }[];
}

export interface Receipt {
      item: Item;
      day: string;
      qty: number;
      cost: number;
      total: number;
      supplier: string;
      type: string;
      receiptId: string;
}

export interface Model {
      today: string;
      nowMinute: number;
      generatedAt: string;
      /** Last complete day: analyses use data up to here so a half-finished day does not distort them. */
      asOf: string;
      firstDay: string;
      lastSaleDay: string;
      lastReceiptDay: string | null;
      sales: Sale[];
      items: Map<number, Item>;
      customers: Map<number, Customer>;
      receipts: Receipt[];
      methods: string[];
      salespeople: string[];
      categories: string[];
      suppliers: string[];
      clearanceIds: Set<number>;
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const str = (v: unknown, fallback = '') => (v === null || v === undefined || v === '' ? fallback : String(v));

export const weekdayOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();

export function buildModel(raw: Snapshot): Model {
      if (raw.version !== 1) throw new Error(`Unsupported data version ${raw.version}. Update the app.`);

      const items = new Map<number, Item>();
      for (const r of raw.items) {
            const name = str(r[1], `Item ${r[0]}`);
            items.set(num(r[0]), {
                  id: num(r[0]), name, category: str(r[2], 'UNCATEGORISED').toUpperCase(), tier: str(r[3], 'UNTIERED').toUpperCase(),
                  stock: num(r[4]), cost: num(r[5]), price: num(r[6]), lifecycle: str(r[7]), inactive: Boolean(r[8]),
                  adjustment: ADJUSTMENT_ITEMS.has(name),
            });
      }
      const itemFor = (id: number, name: unknown) => {
            let item = items.get(id);
            if (!item) {
                  const label = str(name, `Item ${id}`);
                  item = { id, name: label, category: 'UNCATEGORISED', tier: 'UNTIERED', stock: 0, cost: 0, price: 0, lifecycle: '', inactive: false, adjustment: ADJUSTMENT_ITEMS.has(label) };
                  items.set(id, item);
            }
            return item;
      };

      const customers = new Map<number, Customer>();
      const customerFor = (id: number, fallback?: unknown) => {
            let c = customers.get(id);
            if (!c) {
                  c = { id, name: str(fallback, `Customer ${id}`), type: 'UNKNOWN', status: '', catchAll: CATCH_ALL_IDS.has(id), firstDay: null };
                  customers.set(id, c);
            }
            return c;
      };
      for (const r of raw.customers) {
            const c = customerFor(num(r[0]), r[1]);
            c.type = str(r[2], 'UNKNOWN');
            c.status = str(r[3]);
      }

      const byId = new Map<number, Sale>();
      const sales: Sale[] = raw.sales.map((r) => {
            const day = str(r[1]);
            const customer = customerFor(num(r[3]), r[7]);
            if (!customer.firstDay || day < customer.firstDay) customer.firstDay = day;
            const sale: Sale = {
                  id: num(r[0]), day, minute: num(r[2]), weekday: weekdayOf(day), customer,
                  salesperson: str(r[4], 'Unknown'), total: num(r[5]), comment: r[6] === null ? null : String(r[6]),
                  lines: [], payments: [],
            };
            byId.set(sale.id, sale);
            return sale;
      });
      sales.sort((a, b) => (a.day === b.day ? a.minute - b.minute : a.day < b.day ? -1 : 1));

      for (const r of raw.lines) {
            const sale = byId.get(num(r[0]));
            if (!sale) continue;
            sale.lines.push({ sale, item: itemFor(num(r[1]), r[7]), qty: num(r[2]), total: num(r[3]), profit: num(r[4]), unitPrice: num(r[5]), cost: num(r[6]) });
      }
      for (const r of raw.payments) byId.get(num(r[0]))?.payments.push({ method: str(r[1], 'UNKNOWN'), amount: num(r[2]) });

      const receipts: Receipt[] = raw.receipts.filter((r) => r[1] !== null).map((r) => ({
            item: itemFor(num(r[0]), null), day: str(r[1]), qty: num(r[2]), cost: num(r[3]), total: num(r[4]),
            supplier: str(r[5], 'Not recorded'), type: str(r[6]), receiptId: str(r[7]),
      }));

      const today = raw.meta.today;
      const lastSaleDay = sales.length ? sales[sales.length - 1].day : today;
      const yesterday = addDays(today, -1);

      return {
            today,
            nowMinute: raw.meta.now_minute,
            generatedAt: raw.meta.generated_at,
            // If the sync has stopped, do not treat the missing days as zero-sales days.
            asOf: lastSaleDay < yesterday ? lastSaleDay : yesterday,
            firstDay: sales[0]?.day ?? today,
            lastSaleDay,
            lastReceiptDay: receipts.length ? receipts.reduce((a, r) => (r.day > a ? r.day : a), '') : null,
            sales,
            items,
            customers,
            receipts,
            methods: [...new Set(sales.flatMap((s) => s.payments.map((p) => p.method)))].sort(),
            salespeople: [...new Set(sales.map((s) => s.salesperson))].sort(),
            categories: [...new Set([...items.values()].filter((i) => !i.adjustment).map((i) => i.category))].filter((c) => c !== 'UNCATEGORISED').sort(),
            suppliers: [...new Set(receipts.map((r) => r.supplier))].filter((s) => s !== 'Not recorded').sort(),
            clearanceIds: new Set(raw.clearance_item_ids),
      };
}
