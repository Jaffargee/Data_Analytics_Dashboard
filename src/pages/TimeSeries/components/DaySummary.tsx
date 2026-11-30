import { Banknote, Package, Receipt, ShoppingBag, TrendingUp } from 'lucide-react';
import StatCard from '@/components/ui/controls/primitives/StatCard';
import { Segmented } from './Panel';
import { addDays, formatDay, pctChange, METRICS, type DayRow, type MetricKey } from '../utils/series';
import { formatValue } from '../utils/format';

export type CompareMode = 'previous' | 'lastWeek';

const CARDS: { metric: MetricKey; label: string; accent: string; icon: JSX.Element }[] = [
      { metric: 'revenue', label: 'Revenue', accent: 'teal', icon: <Banknote size={18} /> },
      { metric: 'gross_profit', label: 'Gross profit', accent: 'gold', icon: <TrendingUp size={18} /> },
      { metric: 'cogs', label: 'COGS', accent: 'purple', icon: <Receipt size={18} /> },
      { metric: 'sales_count', label: 'Transactions', accent: 'red', icon: <ShoppingBag size={18} /> },
      { metric: 'units_sold', label: 'Items sold', accent: 'gold', icon: <Package size={18} /> },
];

export function DaySummary({ days, selected, compare, onCompare }: {
      days: DayRow[];
      selected: string;
      compare: CompareMode;
      onCompare: (mode: CompareMode) => void;
}) {
      const index = days.findIndex((d) => d.period === selected);
      const day = days[index];
      if (!day) return null;

      const baseline = compare === 'previous'
            ? days[index - 1]
            : days.find((d) => d.period === addDays(selected, -7));
      const margin = METRICS.margin.get(day);

      return (
            <div className="min-w-0 xl:col-span-8">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                        <div>
                              <h2 className="font-display text-lg font-bold text-ink-primary">
                                    {formatDay(selected, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                              </h2>
                              <p className="text-xs text-ink-muted">
                                    {baseline
                                          ? `Changes compare with ${formatDay(baseline.period, { weekday: 'short', day: 'numeric', month: 'short' })}`
                                          : 'No sales on the comparison day, so no changes are shown'}
                              </p>
                        </div>
                        <Segmented
                              label="Compare with"
                              value={compare}
                              onChange={onCompare}
                              options={[{ value: 'previous', label: 'Previous trading day' }, { value: 'lastWeek', label: 'Same day last week' }]}
                        />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {CARDS.map(({ metric, label, accent, icon }) => {
                              const { get, kind } = METRICS[metric];
                              const change = baseline ? pctChange(get(day), get(baseline)) : null;
                              return (
                                    <StatCard
                                          key={metric}
                                          label={label}
                                          accent={accent}
                                          icon={icon}
                                          value={formatValue(get(day), kind)}
                                          sub={baseline ? `Was ${formatValue(get(baseline), kind)}` : undefined}
                                          trend={change ?? undefined}
                                    />
                              );
                        })}
                        <StatCard
                              label="Margin"
                              accent="teal"
                              value={formatValue(margin, 'percent')}
                              sub={baseline ? `Was ${formatValue(METRICS.margin.get(baseline), 'percent')}` : undefined}
                        />
                  </div>
            </div>
      );
}
