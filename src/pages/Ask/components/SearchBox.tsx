import { useMemo, useRef, useState } from 'react';
import Fuse from 'fuse.js';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Model } from '../engine';

export const PRESETS = [
      'What should I do now?',
      'How did last month go?',
      'Why did revenue change in the last 28 days?',
      'What will revenue be in the next 30 days?',
      'Which products need reordering?',
      'Which products are dead stock?',
      'Which customers stopped buying?',
      'Top 10 customers by profit in the last 90 days',
      'Best day of the week',
      'Money received by payment method',
      'Show pricing and discounts in the last 90 days',
      'Atampa vs Lace revenue',
];

export function SearchBox({ model, value, onChange, onSubmit, large, autoFocus }: { model: Model | null; value: string; onChange: (v: string) => void; onSubmit: (q: string) => void; large?: boolean; autoFocus?: boolean }) {
      const [focus, setFocus] = useState(false);
      const [active, setActive] = useState(-1);
      const ref = useRef<HTMLInputElement>(null);

      const fuse = useMemo(() => {
            if (!model) return null;
            const names = [...[...model.items.values()].filter((i) => !i.adjustment).map((i) => ({ n: i.name, kind: 'product' })), ...[...model.customers.values()].filter((c) => !c.catchAll && c.firstDay).map((c) => ({ n: c.name, kind: 'customer' }))];
            return new Fuse(names, { keys: ['n'], threshold: 0.3 });
      }, [model]);

      const suggestions = useMemo(() => {
            const q = value.trim();
            if (q.length < 2) return PRESETS.slice(0, 6);
            const lower = q.toLowerCase();
            const presets = PRESETS.filter((p) => p.toLowerCase().includes(lower)).slice(0, 4);
            const named = (fuse?.search(q, { limit: 4 }) ?? []).map((r) => `Tell me about ${r.item.n}`);
            return [...presets, ...named];
      }, [value, fuse]);

      const run = (q: string) => { setFocus(false); setActive(-1); onSubmit(q); ref.current?.blur(); };
      const listId = 'ask-suggestions';
      const open = focus && suggestions.length > 0;

      return (
            <div className="relative w-full">
                  <form role="search" onSubmit={(e) => { e.preventDefault(); run(active >= 0 ? suggestions[active] : value); }}>
                        <div className={cn('flex items-center gap-3 rounded-full border border-bg-border bg-bg-card px-5 focus-within:border-accent-gold', large ? 'py-3.5' : 'py-2.5')}>
                              <Search size={large ? 20 : 18} className="shrink-0 text-ink-muted" aria-hidden />
                              <input
                                    ref={ref}
                                    value={value}
                                    autoFocus={autoFocus}
                                    onChange={(e) => { onChange(e.target.value); setActive(-1); }}
                                    onFocus={() => setFocus(true)}
                                    onBlur={() => setTimeout(() => setFocus(false), 120)}
                                    onKeyDown={(e) => {
                                          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, suggestions.length - 1)); }
                                          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
                                          else if (e.key === 'Escape') setFocus(false);
                                    }}
                                    role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={active >= 0 ? `ask-opt-${active}` : undefined}
                                    aria-label="Ask a question about your business"
                                    placeholder="Ask anything about your sales, stock, customers…"
                                    className={cn('w-full bg-transparent text-ink-primary placeholder:text-ink-muted focus:outline-none', large ? 'text-base' : 'text-sm')}
                              />
                              <button type="submit" className="shrink-0 rounded-full bg-accent-gold px-4 py-1.5 text-sm font-medium text-bg-base">Ask</button>
                        </div>
                  </form>
                  {open && (
                        <ul id={listId} role="listbox" className="absolute z-20 mt-2 w-full overflow-hidden rounded-lg border border-bg-border bg-bg-panel shadow-xl">
                              {suggestions.map((s, i) => (
                                    <li key={s} id={`ask-opt-${i}`} role="option" aria-selected={i === active}>
                                          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(s); run(s); }} className={cn('flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-ink-secondary hover:bg-bg-hover', i === active && 'bg-bg-hover')}>
                                                <Search size={14} className="text-ink-muted" aria-hidden /> {s}
                                          </button>
                                    </li>
                              ))}
                        </ul>
                  )}
            </div>
      );
}
