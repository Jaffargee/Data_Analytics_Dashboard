/** Shape returned by the Supabase function fn_inventory_capital_report. */
export interface RawProduct {
      id: number;
      name: string;
      category: string;
      revenue: number;
      cogs: number;
      cogs_receipt: number;
      units: number;
      invoices: number;
      received: number;
      stock: number;
      stock_value: number;
      value_days: number;
      end_value: number;
      active_days: number;
      fifo_days: number | null;
      fifo_qty: number;
      fifo_qty_days: number;
      first_batch: number | null;
      first_batch_days: number | null;
      first_receipt: string | null;
      cost_first: number | null;
      cost_last: number | null;
      cost_min: number | null;
      cost_max: number | null;
      cost_changes: number;
      sell_first: number | null;
      sell_last: number | null;
      sell_min: number | null;
      sell_max: number | null;
}

export interface MonthRow {
      month: string;
      days: number;
      revenue: number;
      cogs: number;
      cogs_receipt: number;
      invoices: number;
      received_value: number;
      avg_stock: number;
      end_stock: number;
}

export interface RawReport {
      meta: { from: string; to: string; days: number; first_day: string; last_day: string };
      discounts: number;
      quality: {
            invoices_without_items: { count: number; total: number };
            excluded_account_payments: number;
            last_receipt_date: string | null;
      };
      monthly: MonthRow[];
      products: RawProduct[];
}
