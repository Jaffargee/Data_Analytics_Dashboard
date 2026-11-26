import { useMemo, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { TopBar } from '@/components/ui/TopBar';
import StatCard from '@/components/ui/controls/primitives/StatCard';
import { fmt, fmtCurrency } from '@/lib/utils/formatters';
import { TAB_LIST_CLASS, TAB_TRIGGER_CLASS } from '@/lib/constants/tabs';
import type { StatCardProps } from '@/components/ui/controls/primitives/types';
import { useCapitalReport } from './hooks';
import { GROUPS, NEW_PRODUCT_DAYS, RULE_VERSION, type CapProduct } from './cap';
import { ReportTable, type Column } from './components/ReportTable';
import { capColumns, count, money, percent, priceColumns, times, turnoverColumns } from './columns';
import { GLOSSARY } from './glossary';
import type { MonthRow, RawReport } from './types';

interface CategoryRow {
      category: string;
      products: number;
      revenue: number;
      cogs: number;
      avgStock: number;
      stockNow: number;
}

const monthColumns: Column<MonthRow>[] = [
      { header: 'Month', text: true, value: (m) => m.month },
      money('Revenue', (m) => m.revenue),
      money('COGS', (m) => m.cogs),
      money('GP', (m) => m.revenue - m.cogs),
      percent('Margin', (m) => (m.revenue ? ((m.revenue - m.cogs) / m.revenue) * 100 : null)),
      money('GP (receipt cost)', (m) => m.revenue - m.cogs_receipt),
      count('Invoices', (m) => m.invoices),
      money('Net stock received', (m) => m.received_value),
      money('Avg stock', (m) => m.avg_stock),
      times('Turnover', (m) => (m.avg_stock ? m.cogs / m.avg_stock : null)),
      count('DIO', (m) => (m.cogs ? (m.avg_stock * m.days) / m.cogs : null)),
];

const categoryColumns = (days: number): Column<CategoryRow>[] => [
      { header: 'Category', text: true, value: (c) => c.category },
      count('Products', (c) => c.products),
      money('Revenue', (c) => c.revenue),
      money('COGS', (c) => c.cogs),
      money('GP', (c) => c.revenue - c.cogs),
      percent('Margin', (c) => (c.revenue ? ((c.revenue - c.cogs) / c.revenue) * 100 : null)),
      money('Avg stock', (c) => c.avgStock),
      times('Turnover', (c) => (c.avgStock ? c.cogs / c.avgStock : null)),
      count('DIO', (c) => (c.cogs ? (c.avgStock * days) / c.cogs : null)),
      money('Stock value now', (c) => c.stockNow),
];

function summarise(report: RawReport, products: CapProduct[]) {
      const sum = (get: (p: CapProduct) => number) => products.reduce((total, p) => total + get(p), 0);
      const days = report.meta.days;
      // Discount lines are not tied to a product, so they come off the company total only.
      const revenue = sum((p) => p.revenue) + report.discounts;
      const cogs = sum((p) => p.cogs);
      const avgStock = sum((p) => p.value_days) / days;
      const categories = new Map<string, CategoryRow>();
      for (const p of products) {
            const row = categories.get(p.category) ?? { category: p.category, products: 0, revenue: 0, cogs: 0, avgStock: 0, stockNow: 0 };
            row.products += 1;
            row.revenue += p.revenue;
            row.cogs += p.cogs;
            row.avgStock += p.value_days / days;
            row.stockNow += p.stock_value;
            categories.set(p.category, row);
      }
      return {
            revenue,
            cogs,
            avgStock,
            profit: revenue - cogs,
            profitReceipt: revenue - sum((p) => p.cogs_receipt),
            turnover: avgStock ? cogs / avgStock : 0,
            categories: [...categories.values()],
      };
}

export default function CapitalReportPage() {
      const [draft, setDraft] = useState({ from: '', to: '' });
      const [range, setRange] = useState({ from: '', to: '' });
      const { report, products, isLoading, isFetching, error } = useCapitalReport(range.from, range.to);
      const totals = useMemo(() => (report ? summarise(report, products) : null), [report, products]);
      const invalid = !!draft.from && !!draft.to && draft.from > draft.to;

      const kpis: StatCardProps[] = totals && report ? [
            { label: 'Revenue (net of discounts)', value: fmtCurrency(totals.revenue), sub: `${report.meta.from} to ${report.meta.to} · ${report.meta.days} days`, accent: 'gold' },
            { label: 'Gross profit', value: fmtCurrency(totals.profit), sub: `${totals.revenue ? fmt((totals.profit / totals.revenue) * 100, 2) : 0}% margin · ${fmtCurrency(totals.profitReceipt)} at receipt cost`, accent: 'teal' },
            { label: 'Average stock at cost', value: fmtCurrency(totals.avgStock), sub: `COGS ${fmtCurrency(totals.cogs)}`, accent: 'purple' },
            { label: 'Inventory turnover', value: `${fmt(totals.turnover, 2)}×`, sub: totals.turnover ? `DIO ${fmt(report.meta.days / totals.turnover)} days` : 'No sales', accent: 'red' },
      ] : [];

      const table = (title: string, rows: CapProduct[], columns = capColumns, note?: string, sort = 'GP') => (
            <ReportTable title={title} note={note} rows={rows} columns={columns} rowKey={(p) => p.id}
                  fileName={title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()} searchText={(p) => `${p.name} ${p.category} ${p.code}`} defaultSort={sort} />
      );
      const dateInput = (key: 'from' | 'to', label: string) => (
            <label className="flex flex-col gap-1 text-xs text-ink-muted">
                  {label}
                  <input type="date" value={draft[key]} min={report?.meta.first_day} max={report?.meta.last_day}
                        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                        className="rounded-md border border-bg-border bg-bg-panel px-3 py-1.5 text-ink-primary [color-scheme:dark]" />
            </label>
      );

      return (
            <div className="flex-1 flex flex-col min-h-screen min-w-0 lg:max-w-[calc(100vw-14rem)]">
                  <TopBar title="Inventory & Capital Report" subtitle="Turnover, profit and Capital Allocation Profiles, live from Supabase" />
                  <main className="flex-1 space-y-5 p-3 sm:p-6">
                        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!invalid) setRange(draft); }}>
                              {dateInput('from', 'From')}
                              {dateInput('to', 'To')}
                              <button type="submit" disabled={invalid} className="rounded-md bg-accent-gold/15 border border-accent-gold/40 px-4 py-1.5 text-xs text-accent-gold disabled:opacity-40">Apply</button>
                              <button type="button" onClick={() => { setDraft({ from: '', to: '' }); setRange({ from: '', to: '' }); }} className="rounded-md border border-bg-border px-4 py-1.5 text-xs text-ink-muted">Full timeline</button>
                              {invalid && <span className="text-xs text-red-400">“From” is after “To”.</span>}
                              {isFetching && <span className="text-xs text-ink-muted">Calculating…</span>}
                        </form>

                        {error && (
                              <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
                                    Could not load the report: {(error as { message?: string }).message}
                                    {(error as { code?: string }).code === '42501' && ' This report is not open to anonymous visitors; it needs an authorised Supabase session.'}
                              </div>
                        )}
                        {isLoading && <p className="text-sm text-ink-muted">Loading report…</p>}

                        {report && totals && !products.length && (
                              <p className="rounded-lg border border-bg-border bg-bg-card p-4 text-sm text-ink-muted">
                                    No product data was returned. Check the date range and that this Supabase connection is allowed to read the tables.
                              </p>
                        )}

                        {report && totals && products.length > 0 && (
                              <>
                                    {/* StatCard directly: the shared Stats grid adds a "+0.0%" badge when there is no trend. */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                                          {kpis.map((kpi) => <StatCard key={kpi.label} {...kpi} />)}
                                    </div>
                                    <div className="rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-3 text-xs text-ink-muted space-y-1">
                                          <p><b className="text-ink-primary">Check before deciding:</b> the two cost methods differ by {fmtCurrency(totals.profit - totals.profitReceipt)} in gross profit.
                                                {report.quality.invoices_without_items.count > 0 && ` ${report.quality.invoices_without_items.count} invoices (${fmtCurrency(report.quality.invoices_without_items.total)}) have no item lines and are not counted.`}
                                                {report.quality.excluded_account_payments > 0 && ` Store account payments of ${fmtCurrency(report.quality.excluded_account_payments)} are excluded from sales.`}</p>
                                          <p>Latest receiving record: {report.quality.last_receipt_date ?? 'none'} · Latest sale: {report.meta.last_day} · Stock “now” columns ignore the date filter.</p>
                                    </div>

                                    <Tabs.Root defaultValue="turnover" className="space-y-4">
                                          <Tabs.List className={TAB_LIST_CLASS}>
                                                {[['turnover', 'Turnover'], ['groups', 'Capital groups'], ['products', 'All products'], ['prices', 'Price history'], ['guide', 'How to read']].map(([value, label]) => (
                                                      <Tabs.Trigger key={value} value={value} className={TAB_TRIGGER_CLASS}>{label}</Tabs.Trigger>
                                                ))}
                                          </Tabs.List>

                                          <Tabs.Content value="turnover" className="space-y-4">
                                                <ReportTable title="Monthly performance" note="Monthly figures are before discount lines. Partial months cover only the days in the period." rows={report.monthly} columns={monthColumns} rowKey={(m) => m.month} fileName="monthly-performance" />
                                                <ReportTable title="Turnover by category" rows={totals.categories} columns={categoryColumns(report.meta.days)} rowKey={(c) => c.category} fileName="category-turnover" defaultSort="Revenue" />
                                                {table('Product turnover', products, turnoverColumns, 'First batch days counts from the first receipt up to the end date.', 'Revenue')}
                                          </Tabs.Content>

                                          <Tabs.Content value="groups" className="space-y-4">
                                                <p className="text-xs text-ink-muted">Rules {RULE_VERSION}. L/M/H are thirds of all products in the selected period, so a code can change when the dates change. Search does not change the bands. * = under {NEW_PRODUCT_DAYS} days of history. Actions are starting points, not purchase instructions.</p>
                                                {Object.entries(GROUPS).map(([key, group]) => {
                                                      const rows = products.filter(group.match);
                                                      const stock = rows.reduce((s, p) => s + p.stock_value, 0);
                                                      const gp = rows.reduce((s, p) => s + p.grossProfit, 0);
                                                      return <div key={key}>{table(group.label, rows, capColumns, `Stock now ${fmtCurrency(stock)} · Gross profit ${fmtCurrency(gp)}`, key === 'a' || key === 'watch' ? 'Stock value now' : 'GP')}</div>;
                                                })}
                                          </Tabs.Content>

                                          <Tabs.Content value="products">{table('All products by capital profile', products)}</Tabs.Content>
                                          <Tabs.Content value="prices">{table('Cost and selling price history', products, priceColumns, 'Costs use receipts up to the end date; selling prices use sales inside the period.', 'Cost changes')}</Tabs.Content>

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
