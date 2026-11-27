import { useMemo, useState } from 'react';
import { ReportTable, type Column } from '../../CapitalReport/components/ReportTable';
import { GLOSSARY } from '../glossary';
import { VERDICTS, setEconomics, verdict } from '../lib';
import { productName, type Model } from '../model';
import { FIELD_CLASS, VerdictLabel } from './shared';

function groupRow(model: Model, group: Model['data']['groups'][number]) {
      // The strongest "buys these, then also buys that" reading of the group.
      const best = [...group.rules].sort((x, y) => y.confidence - x.confidence)[0];
      const { margin } = setEconomics(group.ids.map((id) => model.products.get(id)!));
      return {
            ...group,
            size: group.ids.length,
            names: group.ids.map((id) => productName(model, id)).join(' + '),
            given: group.ids.filter((id) => id !== best.then).map((id) => productName(model, id)).join(' + '),
            then: productName(model, best.then),
            best,
            margin,
            verdict: verdict({ n: group.n, lift: best.lift, top_count: group.top_count }, margin),
      };
}

type Row = ReturnType<typeof groupRow>;

export function Groups({ model, plan }: { model: Model; plan: (ids: number[]) => void }) {
      const [size, setSize] = useState(0);
      const all = useMemo(() => model.data.groups.map((g) => groupRow(model, g)), [model]);
      const rows = useMemo(() => (size ? all.filter((r) => r.size === size) : all), [all, size]);
      const columns: Column<Row>[] = [
            { header: 'When they buy', text: true, value: (r) => r.given },
            { header: 'They also buy', text: true, value: (r) => r.then },
            { header: 'Products', value: (r) => r.size },
            { header: 'Times together', value: (r) => r.n },
            { header: 'Chance', value: (r) => r.best.confidence * 100, format: (r) => `${(r.best.confidence * 100).toFixed(1)}% (${r.n}/${r.best.given_count})` },
            { header: 'Lift', value: (r) => r.best.lift, format: (r) => `${r.best.lift.toFixed(2)}×` },
            { header: 'Share of all baskets', value: (r) => r.support * 100, format: (r) => `${(r.support * 100).toFixed(2)}%` },
            { header: 'Set margin', value: (r) => r.margin, format: (r) => `${r.margin.toFixed(1)}%` },
            { header: 'Buyers', value: (r) => r.buyers },
            { header: 'Top buyer %', value: (r) => (r.top_count / r.n) * 100, format: (r) => `${((r.top_count / r.n) * 100).toFixed(0)}%` },
            { header: 'Months', value: (r) => r.months },
            { header: 'Last 60 days', value: (r) => r.last60 },
            { header: 'Suggestion', text: true, value: (r) => VERDICTS[r.verdict].label, format: (r) => <VerdictLabel verdict={r.verdict} /> },
            {
                  header: 'Plan', text: true, value: () => '',
                  format: (r) => <button type="button" onClick={() => plan(r.ids)} className="text-accent-gold underline" aria-label={`Plan ${r.names}`}>Plan</button>,
            },
      ];
      return (
            <div className="space-y-3">
                  <label className="flex w-fit flex-col gap-1 text-xs text-ink-muted">
                        Group size
                        <select className={FIELD_CLASS} value={size} onChange={(e) => setSize(Number(e.target.value))}>
                              <option value={0}>3 and 4 products</option>
                              <option value={3}>3 products</option>
                              <option value={4}>4 products</option>
                        </select>
                  </label>
                  <ReportTable title="Groups of three and four" rows={rows} columns={columns} rowKey={(r) => r.ids.join('-')} glossary={GLOSSARY}
                        note={`Groups seen at least ${model.data.meta.min_count} times. Each row shows the group's strongest direction. Groups of five or more are not calculated.`}
                        fileName="product-groups" searchText={(r) => r.names} defaultSort="Times together" limit={200} />
            </div>
      );
}
