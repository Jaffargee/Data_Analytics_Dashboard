import { useMemo, useState } from 'react';
import EChart from '@/components/charts/EChart';
import { Panel, Segmented } from '../Panel';
import { DataGrid, Tile, Tiles } from './DataGrid';
import { productStats, type Sale } from '../../utils/day';
import { buildRankOption } from '../../utils/charts';
import { formatValue } from '../../utils/format';
import { formatDay } from '../../utils/series';

type RankBy = 'revenue' | 'units' | 'profit' | 'sales';
const RANKS: { value: RankBy; label: string }[] = [
      { value: 'revenue', label: 'Revenue' }, { value: 'units', label: 'Items sold' },
      { value: 'profit', label: 'Gross profit' }, { value: 'sales', label: 'Times bought' },
];

export function ProductsTab({ sales, day }: { sales: Sale[]; day: string }) {
      const [by, setBy] = useState<RankBy>('revenue');
      const products = useMemo(() => productStats(sales), [sales]);
      const top = useMemo(() => [...products].sort((a, b) => b[by] - a[by]).slice(0, 10), [products, by]);
      const kind = by === 'revenue' || by === 'profit' ? 'money' : 'count';
      const option = useMemo(() => buildRankOption(top.map((p) => p.name), top.map((p) => p[by]), kind), [top, by, kind]);
      const leader = (key: RankBy) => [...products].sort((a, b) => b[key] - a[key])[0];
      const categories = new Set(products.map((p) => p.category)).size;

      return (
            <div className="space-y-3">
                  <Tiles>
                        <Tile label="Different products" value={formatValue(products.length, 'count')} hint={`${categories} categories`} />
                        <Tile label="Top by revenue" value={leader('revenue')?.name ?? '—'} hint={leader('revenue') && formatValue(leader('revenue').revenue, 'money')} />
                        <Tile label="Top by items" value={leader('units')?.name ?? '—'} hint={leader('units') && `${formatValue(leader('units').units, 'count')} items`} />
                        <Tile label="Top by gross profit" value={leader('profit')?.name ?? '—'} hint={leader('profit') && formatValue(leader('profit').profit, 'money')} />
                  </Tiles>
                  {top.length > 0 && (
                        <Panel title={`Top 10 products, ${formatDay(day)}`} actions={<Segmented label="Rank by" value={by} onChange={setBy} options={RANKS} />}>
                              <EChart key={`${day}-${by}-${sales.length}`} option={option} height={`${Math.max(180, top.length * 32 + 40)}px`} />
                        </Panel>
                  )}
                  <Panel title="Every product sold" note="Discount and account-payment lines are not products, so they are left out.">
                        <DataGrid rows={products} rowKey={(p) => p.id} fileName={`products_${day}.csv`} searchLabel="Search products"
                              columns={[
                                    { header: 'Product', value: (p) => p.name, wrap: true },
                                    { header: 'Category', value: (p) => p.category },
                                    { header: 'Tier', value: (p) => p.tier },
                                    { header: 'Items', kind: 'count', value: (p) => p.units },
                                    { header: 'Returned', kind: 'count', value: (p) => p.returned },
                                    { header: 'Sales', kind: 'count', value: (p) => p.sales },
                                    { header: 'Customers', kind: 'count', value: (p) => p.customers },
                                    { header: 'Revenue', kind: 'money', value: (p) => p.revenue },
                                    { header: 'Share', kind: 'percent', value: (p) => p.share },
                                    { header: 'Gross profit', kind: 'money', value: (p) => p.profit },
                                    { header: 'Margin', kind: 'percent', value: (p) => p.margin },
                              ]} />
                  </Panel>
            </div>
      );
}
