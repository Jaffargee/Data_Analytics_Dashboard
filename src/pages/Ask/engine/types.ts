import type { MetricKind } from '@/pages/TimeSeries/utils/series';

export type Kind = MetricKind | 'text';
export type Cell = string | number | null;

export interface Kpi {
      label: string;
      value: string;
      /** Signed % change against the comparison period. */
      change?: number | null;
      note?: string;
}

export interface ChartSpec {
      type: 'line' | 'bar' | 'hbar';
      labels: string[];
      series: { name: string; data: (number | null)[]; dashed?: boolean }[];
      /** Optional shaded likely range, aligned with labels. */
      band?: { low: (number | null)[]; high: (number | null)[]; name: string };
      kind: MetricKind;
}

export type Severity = 'urgent' | 'important' | 'watch' | 'good';

export interface Finding {
      id: string;
      area: 'Stock' | 'Customers' | 'Pricing & profit' | 'Sales trend' | 'Data quality';
      severity: Severity;
      title: string;
      evidence: string;
      why: string;
      action: string;
      /** Naira figure used to rank findings; `valueLabel` says what it measures. */
      value: number;
      valueLabel: string;
      /** A question that opens the detail. */
      ask?: string;
}

export type Block =
      | { type: 'kpis'; items: Kpi[] }
      | { type: 'text'; heading?: string; body: string[] }
      | { type: 'table'; heading?: string; columns: { label: string; kind: Kind }[]; rows: Cell[][]; note?: string; asks?: (string | null)[] }
      | { type: 'chart'; heading: string; chart: ChartSpec; note?: string }
      | { type: 'findings'; heading: string; items: Finding[] };

export interface Answer {
      title: string;
      /** How the question was read, shown so a wrong reading is visible. */
      understood: string[];
      /** The direct answer. */
      headline: string;
      blocks: Block[];
      method: string[];
      caveats: string[];
      followups: string[];
}
