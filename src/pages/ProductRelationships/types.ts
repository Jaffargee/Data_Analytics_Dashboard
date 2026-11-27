export interface Product {
      id: number;
      name: string;
      category: string;
      /** Baskets that contain this product. */
      baskets: number;
      multi_baskets: number;
      buyers: number;
      support: number;
      qty: number;
      revenue: number;
      avg_price: number;
      avg_cost: number;
      typical_qty: number;
      stock: number;
}

/** One unordered pair; a < b. */
export interface Pair {
      a: number;
      b: number;
      n: number;
      support: number;
      conf_ab: number;
      conf_ba: number;
      lift: number;
      buyers: number;
      top_count: number;
      months: number;
      last60: number;
      qty_a: number;
      qty_b: number;
}

export interface GroupRule {
      then: number;
      given_count: number;
      confidence: number;
      lift: number;
}

/** Three or four products found in the same basket. */
export interface Group {
      ids: number[];
      n: number;
      support: number;
      buyers: number;
      top_count: number;
      months: number;
      last60: number;
      rules: GroupRule[];
}

export interface Relationships {
      meta: {
            from: string;
            to: string;
            basis: Basis;
            customer_category: string | null;
            max_products: number | null;
            min_count: number;
            baskets: number;
            multi_baskets: number;
            excluded_large_baskets: number;
      };
      products: Product[];
      pairs: Pair[];
      groups: Group[];
}

export type Basis = 'invoice' | 'customer_day';

export interface Filters {
      from: string;
      to: string;
      basis: Basis;
      category: string;
      maxProducts: string;
      minCount: number;
}
