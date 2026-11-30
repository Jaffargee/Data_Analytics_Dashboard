import { periodLabel, METRICS, type Grain, type MetricKey, type SeriesPoint } from '../utils/series';
import { formatChange, formatValue } from '../utils/format';

/** The chart's numbers as text, newest first. */
export function SeriesTable({ points, metric, grain }: { points: SeriesPoint[]; metric: MetricKey; grain: Grain }) {
      const { kind, label } = METRICS[metric];
      const head = ['Period', 'Trading days', label, 'Change', 'Moving average', 'Revenue', 'Gross profit', 'Transactions'];

      return (
            <div className="max-h-96 overflow-auto">
                  <table className="w-full whitespace-nowrap text-xs">
                        <thead className="sticky top-0 bg-bg-card text-ink-muted">
                              <tr>
                                    {head.map((h, i) => <th key={i} className={`px-3 py-2 font-medium ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}
                              </tr>
                        </thead>
                        <tbody className="font-mono text-ink-secondary">
                              {[...points].reverse().map(({ bucket, value, change, movingAvg }) => (
                                    <tr key={bucket.key} className="border-t border-bg-border">
                                          <td className="px-3 py-2 font-body text-ink-primary">
                                                {periodLabel(bucket, grain)}{bucket.partial ? ' (incomplete)' : ''}
                                          </td>
                                          <td className="px-3 text-right">{bucket.tradingDays}</td>
                                          <td className="px-3 text-right">{formatValue(value, kind)}</td>
                                          <td className={`px-3 text-right ${change === null ? '' : change < 0 ? 'text-accent-red' : 'text-accent-teal'}`}>{formatChange(change, kind)}</td>
                                          <td className="px-3 text-right">{formatValue(movingAvg, kind)}</td>
                                          <td className="px-3 text-right">{formatValue(bucket.revenue, 'money')}</td>
                                          <td className="px-3 text-right">{formatValue(bucket.gross_profit, 'money')}</td>
                                          <td className="px-3 text-right">{formatValue(bucket.sales_count, 'count')}</td>
                                    </tr>
                              ))}
                        </tbody>
                  </table>
            </div>
      );
}
