import { useMemo } from 'react';
import EChart from '@/components/charts/EChart';
import { Panel } from './Panel';
import { useDayDetail } from '../hooks';
import { buildHourlyOption } from '../utils/charts';
import { formatDay } from '../utils/series';
import { formatValue } from '../utils/format';

export function DayDetail({ day }: { day: string }) {
      const { data, isLoading, error } = useDayDetail(day);
      const option = useMemo(() => buildHourlyOption(data?.hours ?? []), [data]);
      const title = formatDay(day, { day: 'numeric', month: 'short' });

      if (isLoading || error || !data) {
            return (
                  <Panel title={`Inside ${title}`} className="xl:col-span-12">
                        <p role={error ? 'alert' : 'status'} className={error ? 'text-sm text-accent-red' : 'text-sm text-ink-muted'}>
                              {error ? `Could not load this day: ${error.message}` : 'Loading this day…'}
                        </p>
                  </Panel>
            );
      }

      return (
            <>
                  <Panel title={`Revenue by hour, ${title}`} note="Recorded invoice time, Lagos" className="xl:col-span-5">
                        {/* Remount per day: EChart only initialises its instance on mount. */}
                        <EChart key={day} option={option} height="280px" />
                  </Panel>
                  <Panel title={`Top products, ${title}`} note="By revenue" className="xl:col-span-7">
                        <div className="overflow-x-auto">
                              <table className="w-full text-xs">
                                    <thead className="text-left text-ink-muted">
                                          <tr>
                                                <th className="py-2 pr-3 font-medium">Product</th>
                                                <th className="px-3 text-right font-medium">Items</th>
                                                <th className="px-3 text-right font-medium">Revenue</th>
                                                <th className="px-3 text-right font-medium">Gross profit</th>
                                                <th className="pl-3 text-right font-medium">Margin</th>
                                          </tr>
                                    </thead>
                                    <tbody className="font-mono text-ink-secondary">
                                          {data.products.map((p) => (
                                                <tr key={p.pos_item_id} className="border-t border-bg-border">
                                                      <td className="min-w-40 py-2 pr-3 font-body text-ink-primary">{p.item_name}</td>
                                                      <td className="px-3 text-right">{formatValue(Number(p.product_units_sold), 'count')}</td>
                                                      <td className="px-3 text-right">{formatValue(Number(p.product_revenue), 'money')}</td>
                                                      <td className="px-3 text-right">{formatValue(Number(p.product_gross_profit), 'money')}</td>
                                                      <td className="pl-3 text-right">{formatValue(p.product_margin_pct === null ? null : Number(p.product_margin_pct), 'percent')}</td>
                                                </tr>
                                          ))}
                                    </tbody>
                              </table>
                        </div>
                  </Panel>
            </>
      );
}
