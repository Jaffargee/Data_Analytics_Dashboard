import { VERDICTS, type VerdictKey } from '../lib';
import { productName, type Model } from '../model';

export const FIELD_CLASS = 'rounded-md border border-bg-border bg-bg-panel px-3 py-1.5 text-xs text-ink-primary [color-scheme:dark]';
export const CARD_CLASS = 'rounded-2xl border border-bg-border bg-bg-card p-3 sm:p-4 space-y-3';

export function VerdictLabel({ verdict }: { verdict: VerdictKey }) {
      const v = VERDICTS[verdict];
      return <span className={v.tone} title={v.advice}>{v.label}</span>;
}

export function ProductSelect({ model, value, onChange, label, empty, exclude = [] }: {
      model: Model;
      value: number | null;
      onChange: (id: number | null) => void;
      label: string;
      empty: string;
      exclude?: number[];
}) {
      return (
            <label className="flex min-w-0 flex-col gap-1 text-xs text-ink-muted">
                  {label}
                  <select className={`${FIELD_CLASS} max-w-full sm:min-w-[260px]`} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
                        <option value="">{empty}</option>
                        {[...model.data.products]
                              .sort((a, b) => a.name.trim().localeCompare(b.name.trim()))
                              .filter((p) => p.id === value || !exclude.includes(p.id))
                              .map((p) => <option key={p.id} value={p.id}>{productName(model, p.id)} ({p.baskets})</option>)}
                  </select>
            </label>
      );
}
