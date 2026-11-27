import { useMemo, useState } from 'react';
import { ReportTable, type Column } from '../../CapitalReport/components/ReportTable';
import { GLOSSARY } from '../glossary';
import { MIN_TIMES, VERDICTS, type VerdictKey } from '../lib';
import { linkColumns, linkRow, type LinkRow, type Model } from '../model';
import { FIELD_CLASS, VerdictLabel } from './shared';

export function Pairs({ model, plan }: { model: Model; plan: (ids: number[]) => void }) {
      const [minTimes, setMinTimes] = useState(MIN_TIMES);
      const [only, setOnly] = useState<VerdictKey | ''>('');
      // Each pair is listed once, read from the side with the higher chance.
      const all = useMemo(() => model.data.pairs.map((p) => linkRow(model, p, p.conf_ab >= p.conf_ba ? p.a : p.b)), [model]);
      const rows = useMemo(() => all.filter((r) => r.n >= minTimes && (!only || r.verdict === only)), [all, minTimes, only]);
      const columns: Column<LinkRow>[] = [
            { header: 'When bought', text: true, value: (r) => r.fromName },
            { header: 'Also bought', text: true, value: (r) => r.toName },
            ...linkColumns,
            { header: 'Suggestion', text: true, value: (r) => VERDICTS[r.verdict].label, format: (r) => <VerdictLabel verdict={r.verdict} /> },
            {
                  header: 'Plan', text: true, value: () => '',
                  format: (r) => <button type="button" onClick={() => plan([r.from, r.to])} className="text-accent-gold underline" aria-label={`Plan ${r.fromName} with ${r.toName}`}>Plan</button>,
            },
      ];
      return (
            <div className="space-y-3">
                  <div className="flex flex-wrap items-end gap-3">
                        <label className="flex flex-col gap-1 text-xs text-ink-muted">
                              Show pairs seen at least
                              <select className={FIELD_CLASS} value={minTimes} onChange={(e) => setMinTimes(Number(e.target.value))}>
                                    {[1, 3, 5, MIN_TIMES, 20, 50].map((n) => <option key={n} value={n}>{n} times</option>)}
                              </select>
                        </label>
                        <label className="flex flex-col gap-1 text-xs text-ink-muted">
                              Suggestion
                              <select className={FIELD_CLASS} value={only} onChange={(e) => setOnly(e.target.value as VerdictKey | '')}>
                                    <option value="">All</option>
                                    {(Object.keys(VERDICTS) as VerdictKey[]).map((k) => (
                                          <option key={k} value={k}>{VERDICTS[k].label} ({all.filter((r) => r.n >= minTimes && r.verdict === k).length})</option>
                                    ))}
                              </select>
                        </label>
                  </div>
                  <ReportTable title="Product pairs" note="Each pair appears once, read in its stronger direction. “Reverse chance” is the other direction." rows={rows} columns={columns}
                        rowKey={(r) => `${r.a}-${r.b}`} glossary={GLOSSARY} fileName="product-pairs" searchText={(r) => `${r.fromName} ${r.toName}`} defaultSort="Times together" limit={200} />
            </div>
      );
}
