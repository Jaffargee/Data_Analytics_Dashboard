import { useMemo } from 'react';
import { Panel } from '../Panel';
import { Tile, Tiles } from './DataGrid';
import { methodLabel, methodSummary, type Sale } from '../../utils/day';
import {
      concentration, customerMovers, dayProfile, productMovers, profitDecomposition, revenueDecomposition, tierBreakdown,
      MIN_BASELINE_DAYS, type Baseline, type DayFeatures, type Mover,
} from '../../utils/drivers';
import { formatChange, formatValue } from '../../utils/format';
import { formatDay } from '../../utils/series';

const money = (v: number) => formatValue(Math.round(v), 'money');
const signed = (v: number) => `${v >= 0.5 ? '+' : ''}${money(Math.abs(v) < 0.5 ? 0 : v)}`;

/** Horizontal bars around a zero line, so rises and falls read at a glance. */
function EffectBars({ rows }: { rows: { label: string; value: number; detail?: string }[] }) {
      const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
      return (
            <ul className="space-y-2">
                  {rows.map((r, index) => (
                        <li key={`${r.label}-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-xs">
                              <span className="truncate text-ink-primary" title={r.label}>{r.label}</span>
                              <span className={`font-mono ${r.value < 0 ? 'text-accent-red' : 'text-accent-teal'}`}>{signed(r.value)}</span>
                              <span className="relative col-span-2 mt-1 h-1.5 rounded bg-bg-panel" aria-hidden="true">
                                    <span className="absolute left-1/2 top-0 h-full w-px bg-bg-muted" />
                                    <span className={`absolute top-0 h-full rounded ${r.value < 0 ? 'bg-accent-red' : 'bg-accent-teal'}`}
                                          style={{ width: `${(Math.abs(r.value) / max) * 50}%`, ...(r.value < 0 ? { right: '50%' } : { left: '50%' }) }} />
                              </span>
                              {r.detail && <span className="col-span-2 mt-0.5 text-[11px] text-ink-muted">{r.detail}</span>}
                        </li>
                  ))}
            </ul>
      );
}

const moverRows = (list: Mover[]) => list.map((m) => ({
      label: m.name,
      value: m.change,
      detail: `${money(m.today)} today, typically ${money(m.typical)}${m.note ? ` · ${m.note}` : ''}`,
}));

function UpDown({ title, list, className }: { title: string; list: Mover[]; className?: string }) {
      const up = list.filter((m) => m.change > 0).slice(0, 5);
      const down = list.filter((m) => m.change < 0).slice(-5).reverse();
      return (
            <Panel title={title} note="Compared with the average per trading day" className={className}>
                  <div className="grid gap-5 md:grid-cols-2">
                        {([['Pushed revenue up', up], ['Held revenue back', down]] as const).map(([heading, rows]) => (
                              <div key={heading} className="min-w-0">
                                    <h3 className="mb-2 text-[10px] uppercase tracking-widest text-ink-muted">{heading}</h3>
                                    {rows.length ? <EffectBars rows={moverRows(rows)} /> : <p className="text-xs text-ink-muted">None.</p>}
                              </div>
                        ))}
                  </div>
            </Panel>
      );
}

export function DriversTab({ day, sales, features, baseline }: { day: string; sales: Sale[]; features: DayFeatures[]; baseline: Baseline }) {
      const today = features.find((f) => f.day === day);
      const base = useMemo(() => features.filter((f) => f.day < day).slice(-baseline.days), [features, day, baseline.days]);

      if (!today || baseline.days < MIN_BASELINE_DAYS) {
            return (
                  <Panel title="Sales drivers">
                        <p className="text-sm text-ink-muted">
                              This needs at least {MIN_BASELINE_DAYS} earlier trading days to know what is typical. Pick a later day.
                        </p>
                  </Panel>
            );
      }

      const split = revenueDecomposition(today, base);
      const profit = profitDecomposition(today, base);
      const conc = concentration(sales, day);
      const profile = dayProfile(today, base);
      const products = productMovers(sales, baseline);
      const customers = customerMovers(sales, baseline, day);
      const tiers = tierBreakdown(today, base);
      const methods = methodSummary(sales);
      const methodChange = [...new Set([...methods.map((m) => m.method), ...base.flatMap((r) => Object.keys(r.payments))])]
            .map((method) => {
                  const now = methods.find((m) => m.method === method)?.amount ?? 0;
                  const typical = base.reduce((a, r) => a + (r.payments[method] ?? 0), 0) / base.length;
                  return { label: methodLabel(method), value: now - typical, detail: `${money(now)} today, typically ${money(typical)}` };
            }).sort((a, b) => b.value - a.value);

      // The factor that moved furthest in the same direction as revenue.
      const lead = split && [...split.factors].sort((a, b) => (split.change >= 0 ? b.effect - a.effect : a.effect - b.effect))[0];
      const topProduct = split && (split.change >= 0 ? products[0] : products[products.length - 1]);
      const topCustomer = split && (split.change >= 0 ? customers[0] : customers[customers.length - 1]);

      return (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {split && lead && (
                        <section className="rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-4 text-sm text-ink-secondary xl:col-span-2">
                              <p>
                                    Revenue was <b className="text-ink-primary">{money(today.revenue)}</b>, {money(Math.abs(split.change))}{' '}
                                    {split.change >= 0 ? 'above' : 'below'} the average of the previous {baseline.days} trading days ({money(split.typicalRevenue)}).
                                    The largest factor in that direction was <b className="text-ink-primary">{lead.label.toLowerCase()}</b> ({signed(lead.effect)}).
                                    {topProduct && ` The product that moved most that way was ${topProduct.name} (${signed(topProduct.change)}).`}
                                    {topCustomer && ` The customer that moved most that way was ${topCustomer.name} (${signed(topCustomer.change)})${topCustomer.note ? ', a catch-all account' : ''}.`}
                              </p>
                              <p className="mt-2 text-xs text-ink-muted">
                                    This shows where the difference came from. It cannot say why customers bought more or less. Compared with {formatDay(baseline.from!)} to {formatDay(baseline.to!)}.
                              </p>
                        </section>
                  )}

                  {split && (
                        <Panel title="Revenue: sales × items per sale × revenue per item" note="The three amounts add up to the whole change.">
                              <EffectBars rows={split.factors.map((f) => ({
                                    label: f.label,
                                    value: f.effect,
                                    detail: `${formatValue(f.kind === 'money' ? Math.round(f.today) : Number(f.today.toFixed(1)), f.kind)} today, typically ${formatValue(f.kind === 'money' ? Math.round(f.typical) : Number(f.typical.toFixed(1)), f.kind)}`,
                              }))} />
                        </Panel>
                  )}
                  {profit && (
                        <Panel title={`Gross profit: ${signed(profit.change)} against typical`} note="Split into the amount sold and the margin earned on it.">
                              <EffectBars rows={[
                                    { label: 'From revenue, at the usual margin', value: profit.fromRevenue },
                                    { label: 'From a different margin', value: profit.fromMargin },
                              ]} />
                        </Panel>
                  )}

                  {conc && (
                        <Panel title="How concentrated the day was" note="High figures mean a few sales or buyers made the day." className="xl:col-span-2">
                              <Tiles>
                                    <Tile label="Largest sale" value={formatValue(conc.largestSale, 'percent')} hint={`Without it: ${money(conc.withoutLargest)}`} />
                                    <Tile label={`Top ${conc.topTenthCount} sales (10%)`} value={formatValue(conc.topTenthSales, 'percent')} hint="Share of revenue" />
                                    <Tile label="Top 3 customer accounts" value={formatValue(conc.topThreeCustomers, 'percent')} hint="Includes catch-all accounts" />
                                    <Tile label="Top 5 products" value={formatValue(conc.topFiveProducts, 'percent')} hint="Share of sales, before discounts" />
                              </Tiles>
                        </Panel>
                  )}

                  <Panel title="How unusual was each measure?" note={`Percentile 90 means higher than about 90% of the previous ${base.length} trading days. Beyond ±2σ is rare.`} className="xl:col-span-2">
                        <div className="overflow-x-auto">
                              <table className="w-full whitespace-nowrap text-xs">
                                    <thead className="text-ink-muted">
                                          <tr>{['Measure', 'This day', 'Typical (median)', 'Difference', 'Percentile', 'σ from average'].map((h, i) => <th key={h} className={`px-3 py-2 font-medium ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr>
                                    </thead>
                                    <tbody className="font-mono text-ink-secondary">
                                          {profile.map((r) => {
                                                const diff = r.value === null || r.typical === null ? null
                                                      : r.kind === 'percent' ? r.value - r.typical : r.typical ? ((r.value - r.typical) / r.typical) * 100 : null;
                                                const show = (v: number | null) => formatValue(v === null ? null : r.kind === 'money' ? Math.round(v) : r.kind === 'count' ? Number(v.toFixed(1)) : v, r.kind);
                                                return (
                                                      <tr key={r.label} className="border-t border-bg-border">
                                                            <td className="px-3 py-2 font-body text-ink-primary">{r.label}</td>
                                                            <td className="px-3 text-right">{show(r.value)}</td>
                                                            <td className="px-3 text-right">{show(r.typical)}</td>
                                                            <td className="px-3 text-right">{formatChange(diff, r.kind)}</td>
                                                            <td className="px-3 text-right">{r.percentile === null ? '—' : Math.round(r.percentile)}</td>
                                                            <td className={`px-3 text-right ${r.zScore !== null && Math.abs(r.zScore) >= 2 ? 'text-accent-gold' : ''}`}>{r.zScore === null ? '—' : r.zScore.toFixed(1)}</td>
                                                      </tr>
                                                );
                                          })}
                                    </tbody>
                              </table>
                        </div>
                  </Panel>

                  <UpDown title="Products" list={products} className="xl:col-span-2" />
                  <UpDown title="Customers" list={customers} className="xl:col-span-2" />
                  <Panel title="Price tiers" note="Product sales against the typical day">
                        <EffectBars rows={[...tiers].sort((a, b) => (b.change ?? 0) - (a.change ?? 0)).map((t) => ({ label: t.tier, value: t.change ?? 0, detail: `${money(t.revenue)} today, typically ${money(t.typical ?? 0)}` }))} />
                  </Panel>
                  <Panel title="Payment methods" note="Where the money arrived. This describes how people paid, not why they bought.">
                        <EffectBars rows={methodChange} />
                  </Panel>
            </div>
      );
}
