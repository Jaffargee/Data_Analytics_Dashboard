import { useMemo } from 'react';
import EChart from '@/components/charts/EChart';
import { Panel } from '../Panel';
import { DataGrid, Tile, Tiles } from './DataGrid';
import { tierBreakdown, BASELINE_DAYS, type DayFeatures } from '../../utils/drivers';
import { noiseFloor, tierInfluence } from '../../utils/correlation';
import { buildTierOption } from '../../utils/charts';
import { formatValue } from '../../utils/format';

export function TiersTab({ day, features }: { day: string; features: DayFeatures[] }) {
      const today = features.find((f) => f.day === day);
      const base = useMemo(() => features.filter((f) => f.day < day).slice(-BASELINE_DAYS), [features, day]);
      const trend = useMemo(() => features.filter((f) => f.day <= day).slice(-(BASELINE_DAYS + 1)), [features, day]);
      const option = useMemo(() => buildTierOption(trend), [trend]);
      const influence = useMemo(() => tierInfluence(features), [features]);

      if (!today) return <Panel title="Price tiers"><p className="text-sm text-ink-muted">No data for this day.</p></Panel>;

      const rows = tierBreakdown(today, base);
      const lead = (get: (r: (typeof rows)[number]) => number) => [...rows].sort((a, b) => get(b) - get(a))[0];
      const byRevenue = lead((r) => r.revenue);
      const byUnits = lead((r) => r.units);
      const byProfit = lead((r) => r.profit);
      const riser = base.length ? lead((r) => r.change ?? 0) : null;
      const swing = [...influence].sort((a, b) => (b.swingShare ?? 0) - (a.swingShare ?? 0));

      return (
            <div className="space-y-3">
                  <Tiles>
                        <Tile label="Most revenue" value={byRevenue?.tier ?? '—'} hint={byRevenue && `${formatValue(byRevenue.share, 'percent')} of product sales`} />
                        <Tile label="Most items" value={byUnits?.tier ?? '—'} hint={byUnits && `${formatValue(byUnits.units, 'count')} items`} />
                        <Tile label="Most gross profit" value={byProfit?.tier ?? '—'} hint={byProfit && formatValue(Math.round(byProfit.profit), 'money')} />
                        <Tile label="Biggest rise vs typical" value={riser && (riser.change ?? 0) > 0 ? riser.tier : 'None'}
                              hint={riser && (riser.change ?? 0) > 0 ? `+${formatValue(Math.round(riser.change!), 'money')}` : base.length ? 'No tier beat its average' : 'No earlier days'} />
                  </Tiles>
                  <Panel title="Tiers on this day" note={`"Usual" is the previous ${base.length} trading days.`}>
                        <DataGrid rows={rows} rowKey={(r) => r.tier} fileName={`tiers_${day}.csv`} searchLabel="Search tiers"
                              columns={[
                                    { header: 'Tier', value: (r) => r.tier },
                                    { header: 'Items', kind: 'count', value: (r) => r.units },
                                    { header: 'Revenue', kind: 'money', value: (r) => r.revenue },
                                    { header: 'Share', kind: 'percent', value: (r) => r.share },
                                    { header: 'Usual share', kind: 'percent', value: (r) => r.usualShare },
                                    { header: 'Usual daily revenue', kind: 'money', value: (r) => (r.typical === null ? null : Math.round(r.typical)) },
                                    { header: 'Difference', kind: 'money', value: (r) => (r.change === null ? null : Math.round(r.change)) },
                                    { header: 'Gross profit', kind: 'money', value: (r) => Math.round(r.profit) },
                                    { header: 'Margin', kind: 'percent', value: (r) => r.margin },
                              ]} />
                  </Panel>
                  <Panel title="Tier revenue, recent trading days" note="Ends on the selected day. Darker shades are higher-priced tiers.">
                        <EChart key={day} option={option} height="320px" />
                  </Panel>
                  <Panel title="Which tier drives revenue over time?" note={`All ${features.length} trading days`}>
                        <DataGrid rows={swing} rowKey={(r) => r.tier} fileName="tier_influence.csv" searchLabel="Search tiers"
                              columns={[
                                    { header: 'Tier', value: (r) => r.tier },
                                    { header: 'Days on top', kind: 'count', value: (r) => r.daysOnTop },
                                    { header: 'Share of all revenue', kind: 'percent', value: (r) => r.revenueShare },
                                    { header: 'Share of daily revenue swings', kind: 'percent', value: (r) => r.swingShare },
                                    { header: 'Moves with other tiers', value: (r) => (r.withRest === null ? '—'
                                          : `${r.withRest.toFixed(2)}${Math.abs(r.withRest) < noiseFloor(features.length) ? ' (could be chance)' : ''}`) },
                              ]} />
                        <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-ink-muted">
                              <li><b>Share of revenue swings</b> splits the day-to-day ups and downs in product sales between the tiers. It totals 100%. A tier can be negative if it tends to move against the total.</li>
                              <li><b>Moves with other tiers</b> is a rank correlation, from −1 to +1, between this tier and all the others combined. A positive figure means its strong days are also strong elsewhere. It does not prove this tier causes those sales.</li>
                              <li>Each product is counted in the tier it has <b>today</b>. If a price moved it to another tier, its past sales move with it.</li>
                        </ul>
                  </Panel>
            </div>
      );
}
