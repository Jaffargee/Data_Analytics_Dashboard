import { fmt, fmtCurrency } from '@/lib/utils/formatters';
import type { MetricKind } from './series';

export function formatValue(value: number | null, kind: MetricKind): string {
      if (value === null) return '—';
      if (kind === 'money') return (value < 0 ? '−' : '') + fmtCurrency(Math.abs(value));
      if (kind === 'percent') return `${value.toFixed(2)}%`;
      return fmt(value, Number.isInteger(value) ? 0 : 1);
}

/** Signed change: percent, or percentage points for a percent metric. */
export function formatChange(value: number | null, kind: MetricKind): string {
      if (value === null) return '—';
      const sign = value > 0 ? '+' : value < 0 ? '−' : '';
      return `${sign}${Math.abs(value).toFixed(kind === 'percent' ? 2 : 1)}${kind === 'percent' ? ' pts' : '%'}`;
}

export function compact(value: number, kind: MetricKind): string {
      if (kind === 'percent') return `${Number(value.toFixed(1))}%`;
      const text = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
      return kind === 'money' ? `₦${text}` : text;
}
