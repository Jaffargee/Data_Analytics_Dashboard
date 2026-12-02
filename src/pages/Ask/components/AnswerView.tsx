import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Download } from 'lucide-react';
import EChart from '@/components/charts/EChart';
import { cn } from '@/lib/utils';
import { formatValue, formatChange } from '@/pages/TimeSeries/utils/format';
import { downloadText } from '@/pages/TimeSeries/utils/download';
import type { Answer, Block, Cell, Finding, Kpi } from '../engine/types';
import { buildOption } from '../chart';
import { toMarkdown } from '../markdown';
import { shortMoney } from '../engine/text';

const SEV: Record<Finding['severity'], { label: string; cls: string }> = {
      urgent: { label: 'Urgent', cls: 'bg-accent-red/15 text-accent-red' },
      important: { label: 'Important', cls: 'bg-accent-gold/15 text-accent-gold' },
      watch: { label: 'Watch', cls: 'bg-accent-purple/15 text-accent-purple' },
      good: { label: 'Good news', cls: 'bg-accent-teal/15 text-accent-teal' },
};

const show = (kind: string, v: Cell) => (v === null ? '—' : typeof v === 'number' ? formatValue(v, kind === 'text' ? 'count' : (kind as 'money' | 'count' | 'percent')) : v);

function Card({ heading, note, children }: { heading?: string; note?: string; children: React.ReactNode }) {
      return (
            <section className="min-w-0 rounded-lg border border-bg-border bg-bg-card p-4">
                  {heading && <h3 className="mb-3 font-display text-sm font-bold text-ink-primary">{heading}</h3>}
                  {children}
                  {note && <p className="mt-2 text-xs text-ink-muted">{note}</p>}
            </section>
      );
}

function KpiRow({ items }: { items: Kpi[] }) {
      return (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                  {items.map((k) => {
                        const kind = k.note === 'points' ? 'percent' : 'count';
                        return (
                              <div key={k.label} className="rounded-lg border border-bg-border bg-bg-card p-3">
                                    <div className="text-[10px] uppercase tracking-widest text-ink-muted">{k.label}</div>
                                    <div className="mt-1 break-words font-display text-lg font-bold text-ink-primary">{k.value}</div>
                                    {k.change !== undefined && k.change !== null && (
                                          <div className={cn('mt-0.5 flex items-center gap-1 text-xs', k.change > 0 ? 'text-accent-teal' : k.change < 0 ? 'text-accent-red' : 'text-ink-muted')}>
                                                {k.change > 0 ? <ArrowUp size={12} aria-hidden /> : k.change < 0 ? <ArrowDown size={12} aria-hidden /> : null}
                                                <span>{formatChange(k.change, kind)} <span className="text-ink-muted">vs before</span></span>
                                          </div>
                                    )}
                              </div>
                        );
                  })}
            </div>
      );
}

function DataTable({ block, onAsk }: { block: Extract<Block, { type: 'table' }>; onAsk: (q: string) => void }) {
      const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
      const order = useMemo(() => {
            const idx = block.rows.map((_, i) => i);
            if (!sort) return idx;
            return idx.sort((a, b) => {
                  const x = block.rows[a][sort.col]; const y = block.rows[b][sort.col];
                  if (x === null) return 1; if (y === null) return -1;
                  return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir;
            });
      }, [block.rows, sort]);
      return (
            <div className="overflow-x-auto">
                  <table className="w-full min-w-max border-collapse text-left text-sm">
                        <thead>
                              <tr className="border-b border-bg-border text-[11px] uppercase tracking-wider text-ink-muted">
                                    {block.columns.map((c, i) => (
                                          <th key={c.label} className={cn('px-2 py-2 font-medium', c.kind !== 'text' && 'text-right')} aria-sort={sort?.col === i ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                                                <button type="button" onClick={() => setSort((s) => (s?.col === i ? { col: i, dir: (s.dir * -1) as 1 | -1 } : { col: i, dir: c.kind === 'text' ? 1 : -1 }))} className="uppercase tracking-wider hover:text-ink-primary">
                                                      {c.label}{sort?.col === i ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
                                                </button>
                                          </th>
                                    ))}
                              </tr>
                        </thead>
                        <tbody>
                              {order.map((r) => (
                                    <tr key={r} className="border-b border-bg-border/60 hover:bg-bg-hover">
                                          {block.rows[r].map((v, i) => {
                                                const ask = i === 0 ? block.asks?.[r] : null;
                                                return (
                                                      <td key={i} className={cn('px-2 py-1.5', block.columns[i].kind !== 'text' ? 'whitespace-nowrap text-right font-mono text-[13px] tabular-nums text-ink-secondary' : 'text-ink-primary')}>
                                                            {ask ? <button type="button" className="text-left text-accent-gold hover:underline" onClick={() => onAsk(ask)}>{show(block.columns[i].kind, v)}</button> : show(block.columns[i].kind, v)}
                                                      </td>
                                                );
                                          })}
                                    </tr>
                              ))}
                        </tbody>
                  </table>
            </div>
      );
}

function Findings({ items, onAsk }: { items: Finding[]; onAsk: (q: string) => void }) {
      if (!items.length) return <p className="text-sm text-ink-secondary">Nothing needs attention.</p>;
      return (
            <ol className="space-y-3">
                  {items.map((f, i) => (
                        <li key={f.id} className="rounded-lg border border-bg-border bg-bg-panel p-3">
                              <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-xs text-ink-muted">{i + 1}</span>
                                    <span className={cn('rounded px-2 py-0.5 text-[11px] font-medium', SEV[f.severity].cls)}>{SEV[f.severity].label}</span>
                                    <span className="text-[11px] uppercase tracking-wider text-ink-muted">{f.area}</span>
                                    {f.value > 0 && f.valueLabel && <span className="ml-auto font-mono text-xs text-ink-secondary">{shortMoney(f.value)} {f.valueLabel}</span>}
                              </div>
                              <h4 className="mt-1.5 text-sm font-semibold text-ink-primary">{f.title}</h4>
                              <dl className="mt-2 space-y-1 text-sm text-ink-secondary">
                                    <div><dt className="inline font-medium text-ink-primary">Evidence: </dt><dd className="inline">{f.evidence}</dd></div>
                                    <div><dt className="inline font-medium text-ink-primary">Why it matters: </dt><dd className="inline">{f.why}</dd></div>
                                    <div><dt className="inline font-medium text-accent-gold">Do this: </dt><dd className="inline">{f.action}</dd></div>
                              </dl>
                              {f.ask && <button type="button" onClick={() => onAsk(f.ask!)} className="mt-2 text-xs text-accent-gold hover:underline">See the detail →</button>}
                        </li>
                  ))}
            </ol>
      );
}

function BlockView({ block, onAsk }: { block: Block; onAsk: (q: string) => void }) {
      switch (block.type) {
            case 'kpis': return <KpiRow items={block.items} />;
            case 'text': return <Card heading={block.heading}><ul className="space-y-2 text-sm leading-relaxed text-ink-secondary">{block.body.map((t, i) => <li key={i}>{t}</li>)}</ul></Card>;
            case 'table': return <Card heading={block.heading} note={block.note}><DataTable block={block} onAsk={onAsk} /></Card>;
            case 'chart': return <Card heading={block.heading} note={block.note}><EChart option={buildOption(block.chart)} height={block.chart.type === 'hbar' ? `${Math.max(200, block.chart.labels.length * 30 + 20)}px` : '280px'} /></Card>;
            case 'findings': return <Card heading={block.heading}><Findings items={block.items} onAsk={onAsk} /></Card>;
      }
}

export function AnswerView({ answer, asked, onAsk }: { answer: Answer; asked: string; onAsk: (q: string) => void }) {
      const [open, setOpen] = useState(false);
      return (
            <article className="space-y-4">
                  <header className="rounded-lg border border-bg-border bg-bg-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                              <h2 className="font-display text-xl font-bold text-ink-primary">{answer.title}</h2>
                              <button type="button" onClick={() => downloadText(`${answer.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`, toMarkdown(answer, asked), 'text/markdown')} className="flex items-center gap-1.5 rounded-md border border-bg-border px-2.5 py-1.5 text-xs text-ink-secondary hover:bg-bg-hover">
                                    <Download size={14} aria-hidden /> Download report
                              </button>
                        </div>
                        <p className="mt-3 text-base leading-relaxed text-ink-primary">{answer.headline}</p>
                        {answer.understood.length > 0 && (
                              <ul className="mt-3 flex flex-wrap gap-2" aria-label="How the question was read">
                                    {answer.understood.map((u) => <li key={u} className="rounded-full border border-bg-border bg-bg-panel px-2.5 py-1 text-xs text-ink-muted">{u}</li>)}
                              </ul>
                        )}
                  </header>
                  {answer.blocks.map((b, i) => <BlockView key={i} block={b} onAsk={onAsk} />)}
                  {answer.method.length > 0 && (
                        <section className="rounded-lg border border-bg-border bg-bg-card">
                              <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between p-4 text-left font-display text-sm font-bold text-ink-primary">
                                    How this was worked out <ChevronDown size={16} className={cn('transition-transform', open && 'rotate-180')} aria-hidden />
                              </button>
                              {open && <ul className="space-y-1.5 px-4 pb-4 text-sm text-ink-secondary">{answer.method.map((m) => <li key={m}>{m}</li>)}</ul>}
                        </section>
                  )}
                  {answer.caveats.length > 0 && (
                        <section className="rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-4">
                              <h3 className="mb-2 font-display text-sm font-bold text-accent-gold">Read with care</h3>
                              <ul className="space-y-1.5 text-sm text-ink-secondary">{answer.caveats.map((m) => <li key={m}>{m}</li>)}</ul>
                        </section>
                  )}
                  {answer.followups.length > 0 && (
                        <section aria-label="Related questions">
                              <h3 className="mb-2 text-xs uppercase tracking-widest text-ink-muted">You could also ask</h3>
                              <div className="flex flex-wrap gap-2">{answer.followups.map((f) => <button key={f} type="button" onClick={() => onAsk(f)} className="rounded-full border border-bg-border bg-bg-card px-3 py-1.5 text-sm text-ink-secondary hover:border-accent-gold hover:text-accent-gold">{f}</button>)}</div>
                        </section>
                  )}
            </article>
      );
}
