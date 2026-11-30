import { useMemo, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { Download, Table2 } from 'lucide-react';
import { TopBar } from '@/components/ui/TopBar';
import EChart from '@/components/charts/EChart';
import CalenderCard from './components/CalCard';
import { DaySummary, type CompareMode } from './components/DaySummary';
import { DayTabPanels, DayTabTriggers } from './components/day/DayWorkspace';
import { TAB_LIST_CLASS, TAB_TRIGGER_CLASS } from '@/lib/constants/tabs';
import { ChangeSummary } from './components/ChangeSummary';
import { SeriesTable } from './components/SeriesTable';
import { Panel, Segmented } from './components/Panel';
import { useDailySeries } from './hooks';
import { buildTrendOption, buildWeekdayOption } from './utils/charts';
import {
      addDays, aggregate, buildSeries, formatDay, sumTotals, toCsv, weekdayPattern,
      ANOMALY_RULES, ANOMALY_THRESHOLD, METRICS, type DayRow, type Grain, type MetricKey,
} from './utils/series';
import { formatValue } from './utils/format';
import { downloadText } from './utils/download';

type Preset = '30' | '90' | '180' | 'all';

const MA_OPTIONS: Record<Grain, number[]> = { day: [0, 7, 14, 30], week: [0, 4, 8], month: [0, 3] };
const DEFAULT_MA: Record<Grain, number> = { day: 7, week: 4, month: 3 };

export default function TimeSeries() {
      const { data: days, isLoading, error, refetch } = useDailySeries();

      return (
            <div className="relative min-h-screen w-full">
                  <TopBar title="Time Series Analysis" onRefresh={() => refetch()} />
                  {error ? (
                        <p role="alert" className="p-6 text-sm text-accent-red">Could not load sales history: {error.message}</p>
                  ) : isLoading || !days ? (
                        <p role="status" className="p-6 text-sm text-ink-muted">Loading sales history…</p>
                  ) : days.length === 0 ? (
                        <p className="p-6 text-sm text-ink-muted">No sales have been recorded yet.</p>
                  ) : (
                        <Workspace days={days} />
                  )}
            </div>
      );
}

function Workspace({ days }: { days: DayRow[] }) {
      const firstDay = days[0].period;
      const lastDay = days[days.length - 1].period;

      // Open on the latest day with sales: today is often not synced yet.
      const [tab, setTab] = useState('trend');
      const [picked, setPicked] = useState<string | null>(null);
      const selected = picked ?? lastDay;
      const [compare, setCompare] = useState<CompareMode>('previous');
      const [grain, setGrain] = useState<Grain>('day');
      const [metric, setMetric] = useState<MetricKey>('revenue');
      const [maWindow, setMaWindow] = useState(DEFAULT_MA.day);
      const [showAnomalies, setShowAnomalies] = useState(true);
      const [showTable, setShowTable] = useState(false);
      const [preset, setPreset] = useState<Preset | null>('90');
      const [custom, setCustom] = useState({ from: firstDay, to: lastDay });

      const range = preset === null
            ? custom
            : { from: preset === 'all' ? firstDay : addDays(lastDay, 1 - Number(preset)), to: lastDay };

      const tradingDays = useMemo(() => new Set(days.map((d) => d.period)), [days]);
      const series = useMemo(() => buildSeries(aggregate(days, grain), metric, grain, maWindow), [days, grain, metric, maWindow]);
      // Weeks and months stay whole: any period that overlaps the range is shown.
      const visible = useMemo(
            () => series.filter((p) => p.bucket.end >= range.from && p.bucket.key <= range.to),
            [series, range.from, range.to],
      );
      const daysInRange = useMemo(() => days.filter((d) => d.period >= range.from && d.period <= range.to), [days, range.from, range.to]);

      // Memoised so selecting a day does not rebuild the chart and reset its zoom.
      const trendOption = useMemo(
            () => buildTrendOption(visible, { metric, grain, maWindow, showAnomalies }),
            [visible, metric, grain, maWindow, showAnomalies],
      );
      const weekdayOption = useMemo(() => buildWeekdayOption(weekdayPattern(daysInRange, metric), metric), [daysInRange, metric]);

      const { kind, label } = METRICS[metric];
      const rangeValue = METRICS[metric].get(sumTotals(daysInRange));
      const perDay = kind === 'percent' || rangeValue === null || !daysInRange.length ? null : rangeValue / daysInRange.length;
      const unusual = visible.filter((p) => p.isAnomaly).length;

      const changeGrain = (next: Grain) => {
            setGrain(next);
            setMaWindow(DEFAULT_MA[next]);
      };

      /** Clicking a period selects its last trading day, which drives the day panels. */
      const selectPoint = (index: number) => {
            const point = visible[index];
            if (!point) return;
            const match = [...days].reverse().find((d) => d.period >= point.bucket.key && d.period <= point.bucket.end);
            if (match) setPicked(match.period);
      };

      const exportCsv = () => downloadText(`time-series_${metric}_${grain}_${range.from}_${range.to}.csv`, toCsv(visible, metric, grain));

      const dateInput = 'rounded-md border border-bg-border bg-bg-panel px-2 py-1.5 font-mono text-xs text-ink-primary [color-scheme:dark]';
      const toolButton = 'inline-flex items-center gap-1.5 rounded-md border border-bg-border px-3 py-1.5 text-xs text-ink-secondary hover:bg-bg-hover';

      return (
            <div className="grid w-full grid-cols-1 items-start gap-3 p-4 sm:p-6 xl:grid-cols-12">
                  <CalenderCard selected={selected} tradingDays={tradingDays} onSelect={setPicked} />
                  <DaySummary days={days} selected={selected} compare={compare} onCompare={setCompare} />

                  <Tabs.Root value={tab} onValueChange={setTab} className="min-w-0 space-y-3 xl:col-span-12">
                  <Tabs.List className={TAB_LIST_CLASS} aria-label="Views">
                        <Tabs.Trigger value="trend" className={TAB_TRIGGER_CLASS}>Trend</Tabs.Trigger>
                        <DayTabTriggers />
                  </Tabs.List>
                  <Tabs.Content value="trend" className="grid grid-cols-1 items-start gap-3 xl:grid-cols-12">
                  <div className="flex min-w-0 flex-wrap items-end gap-3 xl:col-span-12">
                        <Segmented label="Metric" value={metric} onChange={setMetric}
                              options={(Object.keys(METRICS) as MetricKey[]).map((key) => ({ value: key, label: METRICS[key].label }))} />
                        <Segmented label="Interval" value={grain} onChange={changeGrain}
                              options={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} />
                        <Segmented label="Moving average" value={maWindow} onChange={setMaWindow}
                              options={MA_OPTIONS[grain].map((n) => ({ value: n, label: n ? String(n) : 'Off' }))} />
                        <Segmented label="Range" value={preset} onChange={setPreset}
                              options={[{ value: '30', label: '30D' }, { value: '90', label: '90D' }, { value: '180', label: '180D' }, { value: 'all', label: 'All' }]} />
                        <div className="flex items-end gap-2">
                              {(['from', 'to'] as const).map((side) => (
                                    <label key={side} className="text-[10px] uppercase tracking-widest text-ink-muted">
                                          <span className="mb-1 block">{side}</span>
                                          <input
                                                type="date"
                                                className={dateInput}
                                                value={range[side]}
                                                min={side === 'from' ? firstDay : range.from}
                                                max={side === 'to' ? lastDay : range.to}
                                                onChange={(event) => {
                                                      if (!event.target.value) return;
                                                      setCustom({ ...range, [side]: event.target.value });
                                                      setPreset(null);
                                                }}
                                          />
                                    </label>
                              ))}
                        </div>
                  </div>

                  <Panel
                        title={`${label} over time`}
                        note={[
                              `${formatDay(range.from)} to ${formatDay(range.to)}`,
                              `${kind === 'percent' ? 'Range margin' : 'Total'} ${formatValue(rangeValue, kind)}`,
                              perDay === null ? null : `${formatValue(Math.round(perDay), kind)} per trading day`,
                        ].filter(Boolean).join(' · ')}
                        className="xl:col-span-12"
                        actions={
                              <div className="flex flex-wrap gap-2">
                                    <button type="button" className={toolButton} aria-pressed={showAnomalies} onClick={() => setShowAnomalies((v) => !v)}>
                                          <span className={`h-2 w-2 rounded-full ${showAnomalies ? 'bg-accent-gold' : 'bg-bg-muted'}`} />
                                          Unusual periods ({unusual})
                                    </button>
                                    <button type="button" className={toolButton} aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}>
                                          <Table2 size={14} /> {showTable ? 'Hide table' : 'Show table'}
                                    </button>
                                    <button type="button" className={toolButton} onClick={exportCsv} disabled={!visible.length}>
                                          <Download size={14} /> Export CSV
                                    </button>
                              </div>
                        }
                  >
                        {visible.length ? (
                              <EChart option={trendOption} height="490px" onPointClick={selectPoint} />
                        ) : (
                              <p className="py-12 text-center text-sm text-ink-muted">No sales in this range.</p>
                        )}
                        <p className="mt-2 text-xs text-ink-muted">
                              Click a point to open that {grain === 'day' ? 'day' : `${grain}'s last trading day`}. Drag the slider (or Ctrl + scroll) to zoom.
                              Circles mark values at least {ANOMALY_THRESHOLD} standard deviations from the previous {ANOMALY_RULES[grain].window} {grain}s.
                              Changes compare with the previous period that had sales{grain === 'day' ? '' : '; incomplete periods are not compared'}.
                              Very large changes are cut off at the edge of the lower panel; hover for the exact figure.
                        </p>
                        {showTable && <div className="mt-4"><SeriesTable points={visible} metric={metric} grain={grain} /></div>}
                  </Panel>

                  <ChangeSummary points={visible} metric={metric} grain={grain} className="xl:col-span-6" />
                  <Panel
                        title={metric === 'margin' ? 'Margin by weekday' : `Average ${label.toLowerCase()} by weekday`}
                        note="Trading days in the selected range"
                        className="xl:col-span-6"
                  >
                        <EChart option={weekdayOption} height="320px" />
                  </Panel>
                  </Tabs.Content>
                  <DayTabPanels day={selected} tab={tab} />
                  </Tabs.Root>

                  <p className="text-xs text-ink-muted xl:col-span-12">
                        Data covers {formatDay(firstDay)} to {formatDay(lastDay)} ({days.length} trading days).
                  </p>
            </div>
      );
}
