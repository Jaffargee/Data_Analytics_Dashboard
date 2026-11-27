import { useMemo } from 'react';
import { fmt } from '@/lib/utils/formatters';
import { ReportTable, type Column } from '../../CapitalReport/components/ReportTable';
import { GLOSSARY } from '../glossary';
import { MIN_TIMES, VERDICTS, pairKey } from '../lib';
import { linkColumns, linkRow, productName, type LinkRow, type Model } from '../model';
import { CARD_CLASS, ProductSelect, VerdictLabel } from './shared';

const columns: Column<LinkRow>[] = [
      { header: 'Also bought', text: true, value: (r) => r.toName },
      ...linkColumns,
      { header: 'Suggestion', text: true, value: (r) => VERDICTS[r.verdict].label, format: (r) => <VerdictLabel verdict={r.verdict} /> },
];

export function Lookup({ model, a, b, setA, setB, plan }: {
      model: Model;
      a: number;
      b: number | null;
      setA: (id: number) => void;
      setB: (id: number | null) => void;
      plan: (ids: number[]) => void;
}) {
      const product = model.products.get(a)!;
      const rows = useMemo(
            () => model.data.pairs.filter((p) => p.a === a || p.b === a).map((p) => linkRow(model, p, a)),
            [model, a]
      );
      // Rank only pairs seen often enough, so a 1-out-of-1 fluke never tops the list.
      const top = rows.filter((r) => r.n >= MIN_TIMES).sort((x, y) => y.chance - x.chance).slice(0, 10);
      const scale = top[0]?.chance || 1;
      const second = b === null || b === a ? null : model.products.get(b) ?? null;
      const pair = second ? model.pairs.get(pairKey(a, second.id)) : undefined;
      const answer = second && pair ? linkRow(model, pair, a) : null;
      const name = productName(model, a);

      return (
            <div className="space-y-4">
                  <section className={CARD_CLASS}>
                        <div className="flex flex-wrap gap-3">
                              <ProductSelect model={model} label="When a customer buys (A)" empty="Choose a product" value={a} onChange={(id) => id !== null && setA(id)} />
                              <ProductSelect model={model} label="How likely are they to also buy (E)?" empty="Choose a second product (optional)" value={second?.id ?? null} onChange={setB} exclude={[a]} />
                        </div>
                        <p className="text-xs text-ink-muted">
                              {name} is in {fmt(product.baskets)} baskets. {fmt(product.multi_baskets)} of them had at least one other product
                              {' '}({product.baskets ? ((product.multi_baskets / product.baskets) * 100).toFixed(0) : 0}%).
                        </p>
                        {second && (
                              <div className="rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-4 space-y-1" aria-live="polite">
                                    <p className="font-display text-2xl font-semibold text-accent-gold">{((answer?.chance ?? 0) * 100).toFixed(1)}%</p>
                                    <p className="text-sm text-ink-primary">
                                          {fmt(answer?.n ?? 0)} of the {fmt(product.baskets)} baskets with {name} also had {productName(model, second.id)}.
                                    </p>
                                    {answer ? (
                                          <>
                                                <p className="text-xs text-ink-muted">
                                                      Across all baskets, {productName(model, second.id)} appears {(second.support * 100).toFixed(1)}% of the time, so the lift is {answer.lift.toFixed(2)}×.
                                                      Cautious chance: {(answer.cautious * 100).toFixed(1)}%. The other way round: {(answer.reverse * 100).toFixed(1)}%.
                                                </p>
                                                <p className="text-xs"><VerdictLabel verdict={answer.verdict} /> <span className="text-ink-muted">– {VERDICTS[answer.verdict].advice}</span></p>
                                                <button type="button" onClick={() => plan([a, second.id])} className="rounded-md border border-accent-gold/40 px-3 py-1.5 text-xs text-accent-gold hover:bg-accent-gold/10">
                                                      Plan this bundle
                                                </button>
                                          </>
                                    ) : <p className="text-xs text-ink-muted">They never appear in the same basket with these filters.</p>}
                              </div>
                        )}
                  </section>

                  <section className={CARD_CLASS}>
                        <h2 className="font-display font-semibold text-sm text-ink-primary">Most likely to be bought with {name}</h2>
                        <p className="text-xs text-ink-muted">Only products seen together at least {MIN_TIMES} times. A high bar with a lift near 1× just means the product sells often.</p>
                        {top.map((r) => (
                              <button type="button" key={r.to} onClick={() => setB(r.to)} className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-center gap-2 text-left text-xs hover:bg-bg-hover">
                                    <span className="truncate text-ink-primary">{r.toName}</span>
                                    <span className="h-3 rounded bg-bg-panel"><span className="block h-3 rounded bg-accent-gold/70" style={{ width: `${(r.chance / scale) * 100}%` }} /></span>
                                    <span className="font-mono text-ink-muted">{(r.chance * 100).toFixed(1)}% · {r.n}× · lift {r.lift.toFixed(1)}</span>
                              </button>
                        ))}
                        {!top.length && <p className="text-xs text-ink-muted">No product has been bought with it {MIN_TIMES} times or more. The table below shows the smaller numbers; treat them as hints only.</p>}
                  </section>

                  <ReportTable title={`Everything bought with ${name}`} rows={rows} columns={columns} rowKey={(r) => r.to} glossary={GLOSSARY}
                        fileName={`bought-with-${a}`} searchText={(r) => r.toName} defaultSort="Times together" />
            </div>
      );
}
