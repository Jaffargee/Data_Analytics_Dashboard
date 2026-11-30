import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Panel({ title, note, actions, className, children }: {
      title: string;
      note?: string;
      actions?: ReactNode;
      className?: string;
      children: ReactNode;
}) {
      return (
            <section className={cn('min-w-0 rounded-lg border border-bg-border bg-bg-card p-4', className)}>
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                        <div>
                              <h2 className="font-display text-sm font-bold text-ink-primary">{title}</h2>
                              {note && <p className="mt-0.5 text-xs text-ink-muted">{note}</p>}
                        </div>
                        {actions}
                  </div>
                  {children}
            </section>
      );
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: {
      label: string;
      value: T | null;
      options: { value: T; label: string }[];
      onChange: (value: T) => void;
}) {
      return (
            <div className="min-w-0">
                  <span className="mb-1 block text-[10px] uppercase tracking-widest text-ink-muted">{label}</span>
                  <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-lg border border-bg-border bg-bg-panel p-1">
                        {options.map((option) => (
                              <button
                                    key={option.value}
                                    type="button"
                                    aria-pressed={value === option.value}
                                    onClick={() => onChange(option.value)}
                                    className={cn(
                                          'shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs',
                                          value === option.value ? 'bg-accent-gold/15 text-accent-gold' : 'text-ink-muted hover:bg-bg-hover',
                                    )}
                              >
                                    {option.label}
                              </button>
                        ))}
                  </div>
            </div>
      );
}
