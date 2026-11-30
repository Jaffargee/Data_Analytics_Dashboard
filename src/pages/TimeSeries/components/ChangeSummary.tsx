import { Panel } from './Panel';
import { analyzeChanges, periodLabel, METRICS, type Grain, type MetricKey, type SeriesPoint } from '../utils/series';
import { formatChange } from '../utils/format';

export function ChangeSummary({ points, metric, grain, className }: {
      points: SeriesPoint[];
      metric: MetricKey;
      grain: Grain;
      className?: string;
}) {
      const { kind, label } = METRICS[metric];
      const s = analyzeChanges(points);
      const change = (v: number | null) => formatChange(v, kind);
      const when = (p: SeriesPoint | null) => (p ? periodLabel(p.bucket, grain) : '');
      const spread = s.volatility === null ? '—' : `${s.volatility.toFixed(kind === 'percent' ? 2 : 1)}${kind === 'percent' ? ' pts' : '%'}`;

      const rows: [string, string, string?][] = [
            ['Median change', change(s.median), 'The typical move'],
            ['Mean change', change(s.mean), kind === 'percent' ? undefined : 'Pulled upward by rebounds after quiet periods'],
            ['Volatility', spread, 'Standard deviation of changes'],
            ['Best', change(s.best?.change ?? null), when(s.best)],
            ['Worst', change(s.worst?.change ?? null), when(s.worst)],
            ['Rises / falls', `${s.up} / ${s.down}`],
            ['Above the mean', `${s.aboveMean}`, `Their average: ${change(s.upperClusterMean)}`],
            ['Below the mean', `${s.belowMean}`, `Their average: ${change(s.lowerClusterMean)}`],
      ];

      return (
            <Panel title={`${label}: ${grain}-over-${grain} change`} note={`${s.count} comparisons in this range`} className={className}>
                  {s.count === 0 ? (
                        <p className="text-sm text-ink-muted">Not enough complete periods in this range to compare.</p>
                  ) : (
                        <dl className="grid grid-cols-2 gap-3">
                              {rows.map(([term, value, hint]) => (
                                    <div key={term} className="rounded-md border border-bg-border bg-bg-panel p-3">
                                          <dt className="text-[10px] uppercase tracking-widest text-ink-muted">{term}</dt>
                                          <dd className="mt-1 font-mono text-base text-ink-primary">{value}</dd>
                                          {hint && <dd className="mt-0.5 text-[11px] text-ink-muted">{hint}</dd>}
                                    </div>
                              ))}
                        </dl>
                  )}
            </Panel>
      );
}
