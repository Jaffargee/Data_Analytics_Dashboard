import { useMemo, useState } from 'react';
import EChart from '@/components/charts/EChart';
import { Panel, Segmented } from '../Panel';
import { DataGrid } from './DataGrid';
import { VARIABLES, correlate, linkedByFormula, noiseFloor, pairValues, strength, type Method } from '../../utils/correlation';
import type { DayFeatures } from '../../utils/drivers';
import { buildScatterOption } from '../../utils/charts';
import { formatDay } from '../../utils/series';

type Window = 30 | 90 | 180 | 0;
const MIN_DAYS = 10;

/** Teal for positive, red for negative, fading to neutral at zero. */
const cellColor = (r: number) => `rgba(${r >= 0 ? '13,148,136' : '229,72,77'},${Math.min(Math.abs(r), 1) * 0.85})`;

export function CorrelationTab({ day, features }: { day: string; features: DayFeatures[] }) {
      const [size, setSize] = useState<Window>(0);
      const [method, setMethod] = useState<Method>('spearman');
      const [target, setTarget] = useState('revenue');
      const [pair, setPair] = useState<[string, string]>(['revenue', 'sales']);

      const rows = useMemo(() => (size ? features.slice(-size) : features), [features, size]);
      const byKey = useMemo(() => new Map(VARIABLES.map((v) => [v.key, v])), []);
      const matrix = useMemo(() => VARIABLES.map((a) => VARIABLES.map((b) => correlate(rows, a, b, method))), [rows, method]);

      const t = VARIABLES.findIndex((v) => v.key === target);
      const ranked = VARIABLES.map((v, i) => ({ v, ...matrix[t][i] }))
            .filter((x) => x.v.key !== target && x.r !== null)
            .sort((a, b) => Math.abs(b.r!) - Math.abs(a.r!));

      const [a, b] = [byKey.get(pair[0])!, byKey.get(pair[1])!];
      const picked = correlate(rows, a, b, method);
      const scatter = useMemo(() => buildScatterOption(pairValues(rows, a, b), a.label, b.label, day), [rows, a, b, day]);

      if (rows.length < MIN_DAYS) {
            return <Panel title="Correlations"><p className="text-sm text-ink-muted">At least {MIN_DAYS} trading days are needed.</p></Panel>;
      }

      return (
            <div className="space-y-3">
                  <section className="rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-4 text-xs text-ink-muted">
                        <p><b className="text-ink-primary">Correlation is not cause.</b> Values run from −1 to +1 and compare whole days, so they use many days, not only {formatDay(day)}. On the scatter chart, that day is the large gold point.</p>
                        <p className="mt-1">With {rows.length} days, values under about ±{noiseFloor(rows.length).toFixed(2)} could easily be chance. With this many pairs, some will pass that line by luck. Days also follow trends, which can inflate a link.</p>
                  </section>
                  <div className="flex flex-wrap gap-3">
                        <Segmented label="Days (latest)" value={size} onChange={setSize}
                              options={[{ value: 30, label: '30' }, { value: 90, label: '90' }, { value: 180, label: '180' }, { value: 0, label: 'All' }]} />
                        <Segmented label="Method" value={method} onChange={setMethod}
                              options={[{ value: 'spearman', label: 'Rank (Spearman)' }, { value: 'pearson', label: 'Linear (Pearson)' }]} />
                        <label className="text-[10px] uppercase tracking-widest text-ink-muted">
                              <span className="mb-1 block">What moves with</span>
                              <select value={target} onChange={(e) => setTarget(e.target.value)}
                                    className="rounded-md border border-bg-border bg-bg-panel px-2 py-2 text-xs normal-case tracking-normal text-ink-primary">
                                    {VARIABLES.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
                              </select>
                        </label>
                  </div>

                  <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
                        <Panel title={`What moves with ${byKey.get(target)!.label.toLowerCase()}`} note="Strongest first. Click a name to plot it.">
                              <DataGrid rows={ranked} rowKey={(x) => x.v.key} fileName={`correlations_${target}.csv`} searchLabel="Search measures"
                                    columns={[
                                          { header: 'Measure', value: (x) => x.v.label, render: (x) => (
                                                <button type="button" className="text-left text-accent-gold underline" onClick={() => setPair([target, x.v.key])}>{x.v.label}</button>
                                          ) },
                                          { header: 'Value', value: (x) => Number(x.r!.toFixed(2)) },
                                          { header: 'Reading', wrap: true, value: (x) => (linkedByFormula(byKey.get(target)!, x.v) ? 'linked by formula' : strength(x.r!, x.n)) },
                                    ]} />
                        </Panel>
                        <Panel title={`${a.label} and ${b.label}`}
                              note={`${picked.r === null ? 'Not enough variation to compare' : `${picked.r.toFixed(2)}, ${linkedByFormula(a, b) ? 'linked by formula, so expected' : strength(picked.r, picked.n)}`} · ${picked.n} days`}>
                              <EChart key={`${pair.join()}-${size}-${day}`} option={scatter} height="360px" />
                        </Panel>
                  </div>

                  <Panel title="All pairs" note="Click a square to plot it. A dot marks pairs linked by their own formulas; faded numbers could be chance.">
                        <div className="max-h-[40rem] overflow-auto">
                              <table className="border-separate border-spacing-0.5 text-[10px]">
                                    <thead>
                                          <tr>
                                                <th className="sticky left-0 top-0 z-20 bg-bg-card" />
                                                {VARIABLES.map((v) => (
                                                      <th key={v.key} className="sticky top-0 z-10 bg-bg-card pb-1 align-bottom font-medium text-ink-muted">
                                                            <span className="inline-block whitespace-nowrap [writing-mode:vertical-rl] rotate-180">{v.label}</span>
                                                      </th>
                                                ))}
                                          </tr>
                                    </thead>
                                    <tbody>
                                          {VARIABLES.map((row, i) => (
                                                <tr key={row.key}>
                                                      <th className="sticky left-0 z-10 whitespace-nowrap bg-bg-card pr-2 text-right font-medium text-ink-muted">{row.label}</th>
                                                      {VARIABLES.map((col, j) => {
                                                            const { r, n } = matrix[i][j];
                                                            if (i === j) return <td key={col.key} className="h-8 w-9 min-w-9 rounded bg-bg-panel" />;
                                                            const linked = linkedByFormula(row, col);
                                                            return (
                                                                  <td key={col.key} className="p-0">
                                                                        <button type="button" onClick={() => setPair([row.key, col.key])}
                                                                              title={`${row.label} and ${col.label}: ${r === null ? 'no value' : r.toFixed(2)}${linked ? ' (linked by formula)' : ''}`}
                                                                              className={`h-8 w-9 min-w-9 rounded font-mono ${r !== null && Math.abs(r) >= noiseFloor(n) ? 'text-white' : 'text-ink-muted'}`}
                                                                              style={{ background: r === null ? 'transparent' : cellColor(r) }}>
                                                                              {r === null ? '—' : r.toFixed(1)}{linked ? '·' : ''}
                                                                        </button>
                                                                  </td>
                                                            );
                                                      })}
                                                </tr>
                                          ))}
                                    </tbody>
                              </table>
                        </div>
                  </Panel>
            </div>
      );
}
