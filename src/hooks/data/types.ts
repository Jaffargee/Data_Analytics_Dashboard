// src/hooks/data/types.ts
/**
 * Core data types for Supabase queries
 */
export type FetchState<T> =
      | { status: 'loading'; data: null; error: null }
      | { status: 'error'; data: null; error: string }
      | { status: 'success'; data: T[]; error: null };
      
// ── Revenue ────────────────────────────────────
export interface RevenueDaily {
      sale_date: string;
      num_sales: number;
      revenue: number;
      items_sold: number;
}

export interface DailyRevenuePctChange {
      sale_date: string;
      revenue: number;
      pct_change: number;
}

export interface RevenueMonthly {
      month: string;
      num_sales: number;
      revenue: number;
      avg_sale: number;
      items_sold: number;
}

// ── Products ────────────────────────────────────
export interface BestSellingItem {
      pos_item_id: number;
      item_name: string;
      category: string;
      selling_price: number;
      cost_price: number;
      total_qty_sold: number;
      total_revenue: number;
      gross_profit: number;
      margin_pct: number;
      times_sold: number;
}

export interface LowStockItem {
      pos_item_id: number;
      item_name: string;
      category: string;
      stock_qty: number;
      reorder_level: number;
      replenish_level: number;
      selling_price: number;
      cost_price: number;
      supplier_id: number;
}

// ── Customers ────────────────────────────────────
export interface TopCustomer {
      id: string;
      pos_customer_id: number;
      customer_name: string;
      total_purchases: number;
      lifetime_value: number;
      avg_purchase: number;
      last_purchase_at: string;
      category: string;
      status_level: string;
}

// ── Sales ────────────────────────────────────
export interface SalesBySalesperson {
      salesperson: string;
      total_sales: number;
      total_revenue: number;
      avg_sale: number;
      items_sold: number;
}

// ── Suppliers ────────────────────────────────────
export interface SupplierStockValue {
      pos_supplier_id: number;
      supplier_name: string;
      num_products: number;
      stock_cost_value: number;
      stock_retail_value: number;
      outstanding_balance: number;
}

// ── Inventory / Working Capital ────────────────────────────────────
export interface DeadStockReportRow {
      pos_item_id: number;
      item_name: string;
      category: string;
      stock_on_hand: number;
      cost_price: number;
      selling_price: number;
      dead_stock_cost_value: number;
      dead_stock_retail_value: number;
      lifecycle_marked_dead_at: string | null;
      days_dead: number;
      last_sold_at: string | null;
      lifecycle_sales_since_dead: number;
      revival_watch_status: string;
}

export interface SlowMovingStockRow {
      pos_item_id: number;
      item_name: string;
      category: string;
      stock_on_hand: number;
      cost_price: number;
      selling_price: number;
      slow_stock_cost_value: number;
      last_sold_at: string | null;
      days_since_last_sale: number;
}

// ── Payments ────────────────────────────────────
export interface PaymentRow {
      account: string;
      amount: number;
}

// ── Category ────────────────────────────────────
export interface CategoryPerformance {
      category: string;
      num_items: number;
      total_qty_sold: number;
      total_revenue: number;
      gross_profit: number;
}

// ── Snapshots ────────────────────────────────────
export interface DailySnapshot {
      metric: string;
      value: number;
}


// Enums based on DEFAULT values and naming conventions in the schema
export type CustomerCategory = 'STANDARD' | 'RGL' |string; // Replace string with other enum values if available
export type CustomerStatusLevel = 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND' | string; // Replace with your exact enum values

export interface Customer {
      // Primary Keys & Identifiers
      id: string; // uuid
      pos_customer_id: number; // integer

      // Personal & Company Info
      first_name: string; // text (not null)
      last_name: string | null; // text
      email: string | null; // text (unique)
      company_name: string | null; // text
      company_phone: string | null; // text
      company_email: string | null; // text
      company_website: string | null; // text

      // Categorization & Status
      category: CustomerCategory; // public.customer_category (default 'STANDARD')
      status_level: CustomerStatusLevel; // public.customer_status_level (default 'SILVER')
      is_active: boolean; // boolean (default true)

      // Metrics & Financials
      total_spent: number; // numeric(15, 2)
      total_orders: number; // integer
      total_quantity_purchased: number; // integer
      lifetime_value: number; // numeric(15, 2)
      profit_contribution: number; // numeric
      balance: number; // numeric(15, 2)
      credit_limit: number; // numeric(15, 2)

      // Billing & Tax Settings
      taxable: boolean; // boolean (default true)
      non_tax_certificate_number: string | null; // text
      default_invoice_terms: string | null; // text
      disable_loyalty: boolean; // boolean (default false)

      // Notifications & Communications
      auto_email_receipt: boolean | null; // boolean
      always_sms_receipt: boolean | null; // boolean
      message_to_show_when_adding_customer_to_sale: string | null; // text
      comment: string | null; // text
      internal_notes: string | null; // text

      // Timestamps (ISO 8601 strings in JS/TS)
      created_at: string | null; // timestamp with time zone
      updated_at: string | null; // timestamp with time zone
      category_updated_at: string | null; // timestamp with time zone
      status_updated_at: string | null; // timestamp with time zone
      last_order_at: string | null; // timestamp with time zone
}

// Utility Types for Database Operations
export type CustomerInsert = Omit<
      Customer,
      | 'id'
      | 'created_at'
      | 'updated_at'
      | 'category'
      | 'status_level'
      | 'is_active'
      | 'total_spent'
      | 'total_orders'
      | 'total_quantity_purchased'
      | 'lifetime_value'
      | 'profit_contribution'
      | 'balance'
      | 'credit_limit'
      | 'taxable'
      | 'disable_loyalty'
> & {
      id?: string;
      category?: CustomerCategory;
      status_level?: CustomerStatusLevel;
      is_active?: boolean;
      total_spent?: number;
      total_orders?: number;
      total_quantity_purchased?: number;
      lifetime_value?: number;
      profit_contribution?: number;
      balance?: number;
      credit_limit?: number;
      taxable?: boolean;
      disable_loyalty?: boolean;
      created_at?: string;
      updated_at?: string;
};

export type CustomerUpdate = Partial<CustomerInsert>;





// Analytics
export interface RevenueWeekRow {
      week_start: string;
      revenue: number;
      profit: number;
      margin_pct: number;
      cogs: number;
      transactions: number;
      unit_sold: number;
      prev_week_revenue: number;
      wow_growth_pct?: number;
      avg_order_value?: number;
}
export interface DiscountTrendRow {
      week_start: string;
      discount_pct: number;
      gross_revenue: number;
      actual_revenue: number;
}
export interface DiscountByItemRow {
      pos_item_id: string | number;
      item_name: string;
      qty_sold: number;
      gross_revenue: number;
      actual_revenue: number;
      discount_given: number;
      discount_rank: number;
      discount_pct: number;
      margin_pct: number;
}
export interface DiscountByCustomerRow {
      pos_customer_id: string | number;
      customer_name: string;
      category: string;
      orders: number;
      gross_revenue: number;
      actual_revenue: number;
      discount_given: number;
      discount_pct: number;
}
export interface ChurnRiskRow {
      pos_customer_id: number;
      churn_status: 'AT RISK' | 'ACTIVE' | 'INSUFFICIENT DATA';
      customer_name: string;
      total_orders: number;
      lifetime_value: number;
      first_order_at: string;
      last_order_at: string;
      avg_days_between_orders: number;
      days_since_last_order: number;
}
export interface RetentionWeekRow {
      week_start: string;
      new_customers: number;
      returning_customers: number;
      total_active_customers: number;
      returning_pct: number;
}
export interface DeadStockRow {
      pos_item_id: string | number;
      item_name: string;
      qty_last_30d: number;
      qty_last_60d: number;
      last_sold_at: string | null;
      status: 'NEVER SOLD' | 'DEAD (60d+)' | 'SLOW (30-60d)' | 'ACTIVE';
}
export interface RevenueAnomalyRow {
      anomaly_status: 'SPIKE' | 'DIP' | 'NORMAL' | 'INSUFFICIENT HISTORY';
      sale_date: string;
      revenue: number;
      trailing_avg: number | null;
      trailing_stddev: number | null;
      z_score: number;
}
export interface BelowCostRow {
      pos_sale_id: number;
      invoice_datetime: string;
      item_name: string;
      customer_name: string;
      quantity: number;
      unit_price: number;
      cost_price: number;
      loss_amount: number;
}
export interface DataQualityRow {
      sales_missing_customer: number;
      pct_sales_missing_customer: number;
      invoice_total_mismatches: number;
      below_cost_line_items: number;
      total_sales: number;
      earliest_sales: string;
      latest_sales: string;
}
export interface AbcRow {
      pos_item_id: number;
      abc_tier: 'A' | 'B' | 'C';
      item_name: string;
      revenue: number;
      cumulative_pct: number;
}

// ── Sales (individual sale / invoice detail) ────────────────────────────────────
export interface SaleDetail {
      pos_sale_id: number;
      pos_customer_id: number | null;
      salesperson: string | null;
      customer_name: string | null;
      comment: string | null;
      is_anonymous_customer: boolean;
      invoice_total: number;
      items_net: number;
      items_sold: number;
      items_returned: number;
      invoice_datetime: string;
}

export interface SaleItemDetail {
      pos_sale_id: number;
      pos_item_id: number;
      name: string;
      quantity: number;
      unit_price: number;
      total: number;
      cost_price: number;
      total_cost: number;
      gross_profit: number;
}

export interface SalePayment {
      pos_sale_id: number;
      account: string;
      amount: number;
}

export interface SaleItemLine {
      pos_item_id: number;
      quantity: number;
      total: number;
      pos_sale_id: number;
}

export interface SaleHeaderDate {
      pos_sale_id: number;
      invoice_datetime: string;
}

// ── Deliveries ────────────────────────────────────
export type DeliveryStatus = 'PENDING' | 'DISPATCHED_TO_PARK' | 'IN_TRANSIT' | 'DELIVERED' | 'FAILED';
export type TransitMode = 'MARKET_RUN' | 'PARK_TRANSIT';
export type TripStatus = 'LOADING' | 'DEPARTED' | 'COMPLETED';

export interface DeliveryRow {
      id: string;
      customer_id: string | null;
      customer_name: string | null;
      customer_phone: string | null;
      pos_sale_id: number | null;
      transit_mode: TransitMode;
      status: DeliveryStatus;
      destination_label: string | null;
      destination_state: string | null;
      destination_lga: string | null;
      destination_country: string | null;
      shop_handover_by: string | null;
      local_runner_name: string | null;
      left_shop_at: string | null;
      trip_id: string | null;
      driver_name: string | null;
      driver_phone: string | null;
      vehicle_plate: string | null;
      park_loaded_at: string | null;
      package_description: string | null;
      package_weight: number | null;
      package_count: number | null;
      delivery_fee: number | null;
      cod_amount: number | null;
      is_paid: boolean;
      delivered_at: string | null;
      notes: string | null;
      failure_reason: string | null;
      created_at: string;
}

export interface DeliveryTripRow {
      id: string;
      destination_state: string | null;
      driver_name: string | null;
      driver_phone: string | null;
      vehicle_plate: string | null;
      park_name: string | null;
      loaded_by: string | null;
      loaded_at: string | null;
      status: TripStatus;
      created_at: string;
}

// ── WhatsApp post tracking ────────────────────────────────────
export interface WhatsappPostRow {
      id: string;
      items_id: string;
      item_name: string;
      media_type: string;
      time: string | null;
      posted_at: string;
      created_at: string;
}
export interface WhatsappPostCorelationRow {
      tracking_id: string;
      items_id: string;
      item_name: string;
      media_type: string;
      time: string | null;
      posted_at: string;
      next_posted_at: string;
      first_sale_at: string;
      last_sale_at: string;
      sales_count: number;
      units_sold: number;
      sales_revenue: number;
      gross_profit: number;
      days_to_last_sale: number;
      days_to_first_sale: number;
}

export interface ItemPickerRow {
      id: string;
      pos_item_id: number;
      item_name: string;
      category: string | null;
}

// ── POS (point of sale) ────────────────────────────────────
export interface PosItemRow {
      pos_item_id: number;
      item_name: string;
      category: string | null;
      selling_price: number;
      promo_price: number | null;
      promo_start_date: string | null;
      promo_end_date: string | null;
      quantity: number;
      inactive: boolean;
      stock_lifecycle_status: 'ACTIVE' | 'SLOW' | 'DEAD' | null;
}

export interface PaymentAccountRow {
      id: string;
      bank_name: string | null;
      name: string;
      account_no: string | null;
      balance: number;
}

// ── Period comparison (fn_period_comparison) ────────────────────────────────────
export interface PeriodComparisonRow {
      metric: string;
      period_1: number;
      period_2: number;
      change: number;
      change_pct: number;
}

export interface PeriodDowRow {
      day_of_week: string;
      dow_num: number;
      transactions: number;
      revenue: number;
      units_sold: number;
}

export interface PeriodTopProductRow {
      item_name: string;
      category: string;
      revenue: number;
      units_sold: number;
      transactions: number;
      avg_price: number;
      rev_per_txn: number;
      gross_profit: number;
      margin_pct: number;
}

export interface PeriodTopCustomerRow {
      customer_name: string;
      revenue: number;
      transactions: number;
      units: number;
      avg_basket: number;
      pct_of_total: number;
}

// ── Customer 360 (previously-unused views) ────────────────────────────────────
export interface CustomerDirectoryRow {
      id: string;
      pos_customer_id: number;
      display_name: string;
      company_name: string | null;
      email: string | null;
      phone: string | null;
      category: string;
      status_level: string;
      is_active: boolean;
      total_spent: number;
      total_orders: number;
      total_quantity_purchased: number;
      lifetime_value: number;
      profit_contribution: number;
      balance: number;
      credit_limit: number;
      last_order_at: string | null;
      days_since_last_order: number | null;
}

export interface CustomerProfitRow {
      pos_customer_id: number;
      profit: number;
}

export interface CustomerCategorySummaryRow {
      category: string;
      customer_count: number;
      total_revenue: number;
      avg_spent: number;
      avg_orders: number;
      pct_of_revenue: number;
}

export interface CustomerAtRiskRow {
      id: string;
      pos_customer_id: number;
      display_name: string;
      company_name: string | null;
      email: string | null;
      phone: string | null;
      category: string;
      status_level: string;
      is_active: boolean;
      total_spent: number;
      total_orders: number;
      total_quantity_purchased: number;
      lifetime_value: number;
      profit_contribution: number;
      balance: number;
      credit_limit: number;
      last_order_at: string | null;
      days_since_last_order: number | null;
}

export interface CustomerIntelligenceRow {
      pos_customer_id: number;
      customer_name: string;
      total_purchases: number;
      lifetime_value: number;
      avg_basket: number;
      total_units: number;
      last_purchase_at: string | null;
      first_purchase_at: string | null;
      avg_purchase: number;
}

// ── Product seasonality (previously-unused views) ────────────────────────────────────
export interface ProductPeakPeriodRow {
      pos_item_id: number;
      item_name: string;
      peak_week: string;
      peak_week_quantity: number;
      peak_week_revenue: number;
}

export interface CategoryBestDayRow {
      category: string;
      day_of_week: string;
      dow_num: number;
      revenue_on_best_day: number;
}

export interface ProductPerformanceRow {
      pos_item_id: number;
      item_name: string;
      category: string;
      selling_price: number;
      cost_price: number;
      total_qty_sold: number;
      total_revenue: number;
      times_sold: number;
      avg_selling_price: number;
      rev_per_transaction: number;
      gross_profit: number;
      margin_pct: number;
}

// ── Revenue extras (previously-unused views) ────────────────────────────────────
export interface RevenueSummaryRow {
      period_day: string;
      period_month: string;
      period_year: string;
      total_sales: number;
      total_revenue: number;
      avg_sale_value: number;
      total_items_sold: number;
      total_items_returned: number;
}

export interface TimeOfDayRow {
      time_bucket: string;
      sort_order: number;
      transactions: number;
      revenue: number;
}







