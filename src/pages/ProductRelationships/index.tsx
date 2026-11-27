import { useMemo, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { TopBar } from '@/components/ui/TopBar';
import StatCard from '@/components/ui/controls/primitives/StatCard';
import type { StatCardProps } from '@/components/ui/controls/primitives/types';
import { fmt } from '@/lib/utils/formatters';
import { TAB_LIST_CLASS, TAB_TRIGGER_CLASS } from '@/lib/constants/tabs';
import { useProductRelationships } from './hooks';
import { buildModel, linkRow } from './model';
import { GLOSSARY } from './glossary';
import { Lookup } from './components/Lookup';
import { Pairs } from './components/Pairs';
import { Groups } from './components/Groups';
import { Matrix } from './components/Matrix';
import { Planner } from './components/Planner';
import { FIELD_CLASS } from './components/shared';
import type { Basis, Filters } from './types';

const DEFAULTS: Filters = { from: '', to: '', basis: 'invoice', category: '', maxProducts: '', minCount: 3 };
const TABS = [['lookup', 'Product lookup'], ['pairs', 'Pairs'], ['groups', '3–4 products'], ['matrix', 'Relationship map'], ['planner', 'Bundle planner'], ['guide', 'How to read']];

export default function ProductRelationshipsPage() {
      const [draft, setDraft] = useState<Filters>(DEFAULTS);
      const [filters, setFilters] = useState<Filters>(DEFAULTS);
      const { data, isLoading, isFetching, error } = useProductRelationships(filters);
      const model = useMemo(() => (data ? buildModel(data) : null), [data]);

      const [tab, setTab] = useState('lookup');
      const [chosenA, setA] = useState<number | null>(null);
      const [b, setB] = useState<number | null>(null);
      const [bundle, setBundle] = useState<number[]>([]);
      // Fall back to the best seller when nothing is chosen or the filters removed the choice.
      const a = chosenA !== null && model?.products.has(chosenA) ? chosenA : model?.data.products[0]?.id ?? null;

      const plan = (ids: number[]) => { setBundle(ids); setTab('planner'); };
      const open = (first: number, second: number) => { setA(first); setB(second); setTab('lookup'); };
      const invalid = !!draft.from && !!draft.to && draft.from > draft.to;
      const set = (patch: Partial<Filters>) => setDraft({ ...draft, ...patch });

      const kpis: StatCardProps[] = useMemo(() => {
            if (!model) return [];
            const { meta, pairs, groups } = model.data;
            const rows = pairs.map((p) => linkRow(model, p, p.a));
            const linked = rows.filter((r) => ['bundle', 'careful', 'noDiscount'].includes(r.verdict));
            return [
                  { label: 'Baskets analysed', value: fmt(meta.baskets), sub: `${meta.from} to ${meta.to}`, accent: 'gold' },
                  { label: 'With 2 or more products', value: fmt(meta.multi_baskets), sub: `${meta.baskets ? ((meta.multi_baskets / meta.baskets) * 100).toFixed(1) : 0}% of baskets`, accent: 'teal' },
                  { label: 'Linked pairs', value: fmt(linked.length), sub: `${linked.filter((r) => r.verdict === 'bundle').length} with margin to test a bundle`, accent: 'purple' },
                  { label: 'Groups of 3–4', value: fmt(groups.length), sub: `Seen at least ${meta.min_count} times`, accent: 'red' },
            ];
      }, [model]);

      const field = (label: string, control: JSX.Element) => (
            <label className="flex flex-col gap-1 text-xs text-ink-muted">{label}{control}</label>
      );

      return (
            <div className="flex-1 flex flex-col min-h-screen min-w-0 lg:max-w-[calc(100vw-14rem)]">
                  <TopBar title="Bought Together" subtitle="Which products sell together, to plan bundles, promos and marketing" />
                  <main className="flex-1 space-y-5 p-3 sm:p-6">
                        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!invalid) setFilters(draft); }}>
                              {field('From', <input type="date" className={FIELD_CLASS} value={draft.from} onChange={(e) => set({ from: e.target.value })} />)}
                              {field('To', <input type="date" className={FIELD_CLASS} value={draft.to} onChange={(e) => set({ to: e.target.value })} />)}
                              {field('One basket is', (
                                    <select className={FIELD_CLASS} value={draft.basis} onChange={(e) => set({ basis: e.target.value as Basis })}>
                                          <option value="invoice">One invoice</option>
                                          <option value="customer_day">Same customer, same day</option>
                                    </select>
                              ))}
                              {field('Customer type', (
                                    <select className={FIELD_CLASS} value={draft.category} onChange={(e) => set({ category: e.target.value })}>
                                          <option value="">All customers</option>
                                          <option value="RESELLER">Resellers</option>
                                          <option value="RETAILER">Retailers</option>
                                          <option value="END_USER">End users</option>
                                    </select>
                              ))}
                              {field('Skip baskets over', (
                                    <select className={FIELD_CLASS} value={draft.maxProducts} onChange={(e) => set({ maxProducts: e.target.value })}>
                                          <option value="">Keep all</option>
                                          {[5, 8, 12].map((n) => <option key={n} value={n}>{n} products</option>)}
                                    </select>
                              ))}
                              {field('Groups seen at least', (
                                    <select className={FIELD_CLASS} value={draft.minCount} onChange={(e) => set({ minCount: Number(e.target.value) })}>
                                          {[3, 5, 10].map((n) => <option key={n} value={n}>{n} times</option>)}
                                    </select>
                              ))}
                              <button type="submit" disabled={invalid} className="rounded-md bg-accent-gold/15 border border-accent-gold/40 px-4 py-1.5 text-xs text-accent-gold disabled:opacity-40">Apply</button>
                              <button type="button" onClick={() => { setDraft(DEFAULTS); setFilters(DEFAULTS); }} className="rounded-md border border-bg-border px-4 py-1.5 text-xs text-ink-muted">Reset</button>
                              {invalid && <span className="text-xs text-red-400">“From” is after “To”.</span>}
                              {isFetching && <span className="text-xs text-ink-muted">Calculating…</span>}
                        </form>

                        {error && (
                              <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
                                    Could not load the analysis: {(error as { message?: string }).message}
                                    {(error as { code?: string }).code === '42501' && ' This report is not open to anonymous visitors; it needs an authorised Supabase session.'}
                              </div>
                        )}
                        {isLoading && <p className="text-sm text-ink-muted">Loading analysis…</p>}
                        {model && a === null && (
                              <p className="rounded-lg border border-bg-border bg-bg-card p-4 text-sm text-ink-muted">
                                    No sales were returned. Check the filters and that this Supabase connection is allowed to read the tables.
                              </p>
                        )}

                        {model && a !== null && (
                              <>
                                    {/* StatCard directly: the shared Stats grid adds a "+0.0%" badge when there is no trend. */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                                          {kpis.map((kpi) => <StatCard key={kpi.label} {...kpi} />)}
                                    </div>
                                    <p className="rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-3 text-xs text-ink-muted">
                                          <b className="text-ink-primary">Before running a promo:</b> these figures show past buying, not proof that a bundle will sell more. Check the number of times, the number of buyers and the margin, then test on a small scale.
                                          {model.data.meta.excluded_large_baskets > 0 && ` ${fmt(model.data.meta.excluded_large_baskets)} large baskets are left out by your filter.`}
                                          {!filters.category && ' Most invoices are from resellers, so use the customer type filter before planning marketing for a particular audience.'}
                                    </p>

                                    <Tabs.Root value={tab} onValueChange={setTab} className="space-y-4">
                                          <Tabs.List className={TAB_LIST_CLASS}>
                                                {TABS.map(([value, label]) => <Tabs.Trigger key={value} value={value} className={TAB_TRIGGER_CLASS}>{label}</Tabs.Trigger>)}
                                          </Tabs.List>
                                          <Tabs.Content value="lookup"><Lookup model={model} a={a} b={b} setA={(id) => { setA(id); setB(null); }} setB={setB} plan={plan} /></Tabs.Content>
                                          <Tabs.Content value="pairs"><Pairs model={model} plan={plan} /></Tabs.Content>
                                          <Tabs.Content value="groups"><Groups model={model} plan={plan} /></Tabs.Content>
                                          <Tabs.Content value="matrix"><Matrix model={model} open={open} /></Tabs.Content>
                                          <Tabs.Content value="planner"><Planner model={model} ids={bundle} setIds={setBundle} /></Tabs.Content>
                                          <Tabs.Content value="guide">
                                                <dl className="rounded-2xl border border-bg-border bg-bg-card p-4 space-y-3 text-sm">
                                                      {Object.entries(GLOSSARY).map(([term, meaning]) => (
                                                            <div key={term} className="grid sm:grid-cols-[200px_1fr] gap-1">
                                                                  <dt className="font-semibold text-accent-gold">{term}</dt>
                                                                  <dd className="text-ink-muted">{meaning}</dd>
                                                            </div>
                                                      ))}
                                                </dl>
                                          </Tabs.Content>
                                    </Tabs.Root>
                              </>
                        )}
                  </main>
            </div>
      );
}
