import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import EChart from '@/components/charts/EChart';
import { Panel } from '../Panel';
import { Badge, DataGrid, Tile, Tiles } from './DataGrid';
import { customerStats, type Sale } from '../../utils/day';
import { buildRankOption } from '../../utils/charts';
import { formatValue } from '../../utils/format';

export function CustomersTab({ sales, day }: { sales: Sale[]; day: string }) {
      const customers = useMemo(() => customerStats(sales, day), [sales, day]);
      const named = customers.filter((c) => !c.catchAll);
      const catchAll = customers.filter((c) => c.catchAll);
      const total = customers.reduce((a, c) => a + c.revenue, 0);
      const catchRevenue = catchAll.reduce((a, c) => a + c.revenue, 0);
      const repeat = named.filter((c) => c.sales > 1).length;
      const top = named.slice(0, 10);
      const option = useMemo(() => buildRankOption(top.map((c) => c.name), top.map((c) => c.revenue), 'money'), [top]);

      return (
            <div className="space-y-3">
                  <Tiles>
                        <Tile label="Named customers" value={formatValue(named.length, 'count')} hint={`${repeat} bought more than once`} />
                        <Tile label="First-time buyers" value={formatValue(named.filter((c) => c.isNew).length, 'count')} hint="First sale in the synced data" />
                        <Tile label="Top named customer" value={top[0]?.name ?? '—'} hint={top[0] && formatValue(top[0].revenue, 'money')} />
                        <Tile label="Catch-all accounts" value={formatValue(catchRevenue, 'money')}
                              hint={total ? `${((catchRevenue / total) * 100).toFixed(1)}% of revenue, many buyers each` : undefined} />
                  </Tiles>
                  {top.length > 0 && (
                        <Panel title="Top 10 named customers" note="Catch-all accounts are left out of this ranking because each one mixes many buyers.">
                              <EChart key={`${day}-${sales.length}`} option={option} height={`${Math.max(180, top.length * 32 + 40)}px`} />
                        </Panel>
                  )}
                  <Panel title="Every customer" note="The Sales tab shows the comment on each catch-all sale.">
                        <DataGrid rows={customers} rowKey={(c) => c.id} fileName={`customers_${day}.csv`} searchLabel="Search customers"
                              columns={[
                                    { header: 'Customer', value: (c) => c.name, wrap: true, render: (c) => (
                                          <>
                                                <Link className="text-ink-primary underline decoration-bg-muted" to={`/customers/customer/${c.id}`}>{c.name}</Link>
                                                {c.catchAll && <Badge>catch-all</Badge>}{c.isNew && <Badge>new</Badge>}
                                          </>
                                    ) },
                                    { header: 'Type', value: (c) => c.type },
                                    { header: 'Sales', kind: 'count', value: (c) => c.sales },
                                    { header: 'Items', kind: 'count', value: (c) => c.units },
                                    { header: 'Revenue', kind: 'money', value: (c) => c.revenue },
                                    { header: 'Share', kind: 'percent', value: (c) => c.share },
                                    { header: 'Average sale', kind: 'money', value: (c) => Math.round(c.avgSale) },
                                    { header: 'Gross profit', kind: 'money', value: (c) => c.profit },
                                    { header: 'Margin', kind: 'percent', value: (c) => c.margin },
                                    { header: 'Top product', value: (c) => c.topProduct, wrap: true },
                                    { header: 'Paid by', value: (c) => c.methods },
                              ]} />
                  </Panel>
            </div>
      );
}
