// Shared wording helpers so numbers read the same everywhere.
import { fmt, fmtCurrency } from '@/lib/utils/formatters';

export const money = (v: number) => (v < 0 ? '−' : '') + fmtCurrency(Math.abs(v));
export const shortMoney = (v: number) => {
      const a = Math.abs(v);
      const sign = v < 0 ? '−' : '';
      if (a >= 1e9) return `${sign}₦${(a / 1e9).toFixed(2)}bn`;
      if (a >= 1e6) return `${sign}₦${(a / 1e6).toFixed(1)}m`;
      if (a >= 1e4) return `${sign}₦${Math.round(a / 1e3)}k`;
      return money(v);
};
export const count = (v: number) => fmt(v, Number.isInteger(v) ? 0 : 1);
export const pct = (v: number | null, digits = 1) => (v === null || !Number.isFinite(v) ? '—' : `${v.toFixed(digits)}%`);
export const plural = (n: number, word: string, many = `${word}s`) => `${count(n)} ${n === 1 ? word : many}`;

/** "up 12.3%", "down 4.0%" or "unchanged". */
export const movement = (change: number | null) =>
      change === null ? 'with no earlier figure to compare' : Math.abs(change) < 0.5 ? 'about unchanged' : `${change > 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}%`;

export const signedMoney = (v: number) => (v > 0 ? '+' : '') + money(v);

export const list = (parts: string[]) => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);
