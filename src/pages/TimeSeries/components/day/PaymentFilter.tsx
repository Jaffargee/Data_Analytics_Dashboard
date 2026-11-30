import { METHOD_KEYS, methodLabel, methodSummary, type Sale } from '../../utils/day';
import { formatValue } from '../../utils/format';
import { cn } from '@/lib/utils';

export function PaymentFilter({ sales, value, onChange }: { sales: Sale[]; value: string | null; onChange: (m: string | null) => void }) {
      const summary = new Map(methodSummary(sales).map((m) => [m.method, m]));
      // The four known accounts always show; any new one appears automatically.
      const keys = [...new Set([...METHOD_KEYS, ...summary.keys()])];
      const total = [...summary.values()].reduce((a, m) => a + m.amount, 0);
      const options = [
            { key: null as string | null, label: 'All methods', sales: sales.length, amount: total },
            ...keys.map((key) => ({ key, label: methodLabel(key), sales: summary.get(key)?.sales ?? 0, amount: summary.get(key)?.amount ?? 0 })),
      ];

      return (
            <div role="group" aria-label="Filter by payment method" className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
                  {options.map((o) => (
                        <button key={o.label} type="button" aria-pressed={value === o.key} onClick={() => onChange(o.key)}
                              className={cn('min-w-0 rounded-lg border p-3 text-left',
                                    value === o.key ? 'border-accent-gold/60 bg-accent-gold/10' : 'border-bg-border bg-bg-card hover:bg-bg-hover')}>
                              <span className="block text-[10px] uppercase tracking-widest text-ink-muted">{o.label}</span>
                              <span className="mt-1 block font-mono text-base text-ink-primary">{formatValue(o.amount, 'money')}</span>
                              <span className="block text-[11px] text-ink-muted">
                                    {o.sales} sales{o.key !== null && total ? ` · ${((o.amount / total) * 100).toFixed(1)}% of money` : ''}
                              </span>
                        </button>
                  ))}
            </div>
      );
}
