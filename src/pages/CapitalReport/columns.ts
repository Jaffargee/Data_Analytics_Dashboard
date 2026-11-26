import { fmt, fmtCurrency } from '@/lib/utils/formatters';
import type { CapProduct } from './cap';
import type { Column } from './components/ReportTable';

type Value = number | null;
const num = <T,>(header: string, get: (r: T) => Value, show: (v: number) => string): Column<T> => ({
      header,
      value: get,
      format: (r) => {
            const v = get(r);
            return v === null ? '–' : show(v);
      },
});
export const money = <T,>(header: string, get: (r: T) => Value) => num<T>(header, get, fmtCurrency);
export const count = <T,>(header: string, get: (r: T) => Value, decimals = 0) => num<T>(header, get, (v) => fmt(v, decimals));
export const percent = <T,>(header: string, get: (r: T) => Value) => num<T>(header, get, (v) => `${fmt(v, 1)}%`);
export const times = <T,>(header: string, get: (r: T) => Value) => num<T>(header, get, (v) => `${fmt(v, 2)}×`);

const product: Column<CapProduct> = {
      header: 'Product',
      text: true,
      value: (p) => p.name,
      format: (p) => `${p.id}. ${p.name}${p.isNew ? ' *' : ''}`,
};

export const capColumns: Column<CapProduct>[] = [
      product,
      { header: 'Code', text: true, value: (p) => p.code },
      money('Revenue', (p) => p.revenue),
      money('GP', (p) => p.grossProfit),
      percent('Margin', (p) => p.margin),
      percent('Margin (receipt cost)', (p) => p.marginReceipt),
      money('Avg capital', (p) => p.avgCapital),
      money('Stock value now', (p) => p.stock_value),
      count('Inv./month', (p) => p.invoicesPerMonth, 1),
      count('DIO', (p) => p.dio),
      count('FIFO days', (p) => p.fifo_days),
      count('GP / capital', (p) => p.productivity, 3),
      percent('Sold %', (p) => p.sellThrough),
      { header: 'Suggested action', text: true, value: (p) => p.action },
];

export const turnoverColumns: Column<CapProduct>[] = [
      product,
      count('Net units', (p) => p.units),
      money('Revenue', (p) => p.revenue),
      money('COGS', (p) => p.cogs),
      money('GP', (p) => p.grossProfit),
      percent('Margin', (p) => p.margin),
      money('GP (receipt cost)', (p) => p.grossProfitReceipt),
      money('Avg capital', (p) => p.avgCapital),
      times('Turnover', (p) => p.turnover),
      count('DIO', (p) => p.dio),
      count('FIFO days', (p) => p.fifo_days),
      {
            header: 'First batch days',
            value: (p) => p.first_batch_days,
            format: (p) => (p.first_batch === null ? '–' : p.first_batch_days ?? 'open'),
      },
      count('Stock now', (p) => p.stock),
      money('Stock value now', (p) => p.stock_value),
];

export const priceColumns: Column<CapProduct>[] = [
      product,
      money('First cost', (p) => p.cost_first),
      money('Latest cost', (p) => p.cost_last),
      money('Lowest cost', (p) => p.cost_min),
      money('Highest cost', (p) => p.cost_max),
      percent('Cost change', (p) => (p.cost_first && p.cost_last !== null ? (p.cost_last / p.cost_first - 1) * 100 : null)),
      count('Cost changes', (p) => p.cost_changes),
      money('First sell', (p) => p.sell_first),
      money('Latest sell', (p) => p.sell_last),
      money('Lowest sell', (p) => p.sell_min),
      money('Highest sell', (p) => p.sell_max),
];
