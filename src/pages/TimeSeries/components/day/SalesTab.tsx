import { useMemo, useState } from 'react';
import EChart from '@/components/charts/EChart';
import { Panel } from '../Panel';
import { Badge, DataGrid, Tile, Tiles, type Column } from './DataGrid';
import { CATCH_ALL_IDS, daySummary, hourlyRevenue, methodLabel, productLines, saleProfit, saleUnits, type Sale } from '../../utils/day';
import { buildHourlyOption } from '../../utils/charts';
import { formatValue } from '../../utils/format';

export function SalesTab({ sales, method, day }: { sales: Sale[]; method: string | null; day: string }) {
      const [openId, setOpenId] = useState<number | null>(null);
      const summary = daySummary(sales);
      const hourly = useMemo(() => buildHourlyOption(hourlyRevenue(sales)), [sales]);
      const open = sales.find((s) => s.sale_id === openId);
      const paid = method === null ? null : sales.reduce((a, s) => a + (s.payments[method] ?? 0), 0);

      const columns: Column<Sale>[] = [
            { header: 'Time', value: (s) => s.time },
            { header: 'Sale', value: (s) => String(s.sale_id), render: (s) => (
                  <button type="button" className="text-accent-gold underline" aria-expanded={openId === s.sale_id}
                        onClick={() => setOpenId(openId === s.sale_id ? null : s.sale_id)}>#{s.sale_id}</button>
            ) },
            { header: 'Customer', value: (s) => s.customer, wrap: true, render: (s) => <>{s.customer}{CATCH_ALL_IDS.has(s.customer_id) && <Badge>catch-all</Badge>}</> },
            { header: 'Comment', value: (s) => s.comment ?? '', wrap: true },
            { header: 'Salesperson', value: (s) => s.salesperson ?? '' },
            { header: 'Paid by', value: (s) => Object.entries(s.payments).map(([m, a]) => `${methodLabel(m)} ${formatValue(a, 'money')}`).join(' + ') },
            ...(method === null ? [] : [{ header: `Via ${methodLabel(method)}`, kind: 'money' as const, value: (s: Sale) => s.payments[method] ?? 0 }]),
            { header: 'Items', kind: 'count', value: saleUnits },
            { header: 'Total', kind: 'money', value: (s) => s.total },
            { header: 'Gross profit', kind: 'money', value: saleProfit },
      ];

      return (
            <div className="space-y-3">
                  <Tiles>
                        <Tile label="Sales" value={formatValue(summary.sales, 'count')} hint={`${formatValue(summary.units, 'count')} items`} />
                        <Tile label="Invoice total" value={formatValue(summary.revenue, 'money')}
                              hint={paid === null ? undefined : `${formatValue(paid, 'money')} of it via ${methodLabel(method!)}`} />
                        <Tile label="Gross profit" value={formatValue(summary.profit, 'money')} hint={`Margin ${formatValue(summary.margin, 'percent')}`} />
                        <Tile label="Average sale" value={formatValue(summary.avgSale === null ? null : Math.round(summary.avgSale), 'money')} />
                  </Tiles>
                  <Panel title={method === null ? 'All sales' : `Sales with a ${methodLabel(method)} payment`}
                        note="Click a sale number to see its items. A split sale appears under each method it used.">
                        <DataGrid rows={sales} columns={columns} rowKey={(s) => s.sale_id} fileName={`sales_${day}${method ? `_${methodLabel(method)}` : ''}.csv`}
                              searchLabel="Search sales" empty="No sales match this payment method on this day." />
                  </Panel>
                  {open && (
                        <Panel title={`Sale #${open.sale_id}`} note={`${open.time} · ${open.customer}`}
                              actions={<button type="button" className="text-xs text-ink-muted underline" onClick={() => setOpenId(null)}>Close</button>}>
                              <DataGrid rows={open.lines.map((l, i) => ({ ...l, key: i }))} rowKey={(l) => l.key} fileName={`sale_${open.sale_id}.csv`} searchLabel="Search items"
                                    columns={[
                                          { header: 'Item', value: (l) => l.name, wrap: true },
                                          { header: 'Tier', value: (l) => (productLines({ ...open, lines: [l] }).length ? l.tier ?? 'UNTIERED' : 'adjustment') },
                                          { header: 'Qty', kind: 'count', value: (l) => l.qty },
                                          { header: 'Total', kind: 'money', value: (l) => l.total },
                                          { header: 'Gross profit', kind: 'money', value: (l) => l.profit },
                                    ]} />
                        </Panel>
                  )}
                  {sales.length > 0 && (
                        <Panel title="Revenue by hour" note="Recorded invoice time, Lagos">
                              <EChart key={`${day}-${method}`} option={hourly} height="260px" />
                        </Panel>
                  )}
            </div>
      );
}
