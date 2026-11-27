import { useState } from 'react';
import { orient, pairKey } from '../lib';
import { productName, type Model } from '../model';
import { CARD_CLASS, FIELD_CLASS } from './shared';

type Mode = 'chance' | 'lift' | 'times';

export function Matrix({ model, open }: { model: Model; open: (a: number, b: number) => void }) {
      const [size, setSize] = useState(15);
      const [mode, setMode] = useState<Mode>('chance');
      // Products arrive already ordered by how many baskets they are in.
      const products = model.data.products.slice(0, size);
      const cell = (row: number, column: number) => {
            const pair = model.pairs.get(pairKey(row, column));
            if (!pair) return null;
            const link = orient(pair, row);
            return { link, value: mode === 'chance' ? link.chance : mode === 'lift' ? link.lift : link.n };
      };
      const values = products.flatMap((r) => products.map((c) => (r.id === c.id ? 0 : cell(r.id, c.id)?.value ?? 0)));
      // Lift is capped so one rare, extreme value does not wash out the rest.
      const ceiling = mode === 'lift' ? 5 : Math.max(...values, 0) || 1;

      return (
            <section className={CARD_CLASS}>
                  <div className="flex flex-wrap items-end gap-3">
                        <label className="flex flex-col gap-1 text-xs text-ink-muted">
                              Show
                              <select className={FIELD_CLASS} value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                                    <option value="chance">Chance (row → column)</option>
                                    <option value="lift">Lift</option>
                                    <option value="times">Times together</option>
                              </select>
                        </label>
                        <label className="flex flex-col gap-1 text-xs text-ink-muted">
                              Best-selling products
                              <select className={FIELD_CLASS} value={size} onChange={(e) => setSize(Number(e.target.value))}>
                                    {[10, 15, 20, 30].map((n) => <option key={n} value={n}>Top {n}</option>)}
                              </select>
                        </label>
                  </div>
                  <p className="text-xs text-ink-muted">
                        Read across a row: “when a customer buys the row product …” and the column is the other product. Darker means higher{mode === 'lift' ? ' (colour stops getting darker at 5×)' : ''}.
                        Column numbers match the row numbers. Faded cells happened fewer than 10 times. Click a cell for the details.
                  </p>
                  <div className="overflow-auto max-h-[70vh]">
                        <table className="border-separate border-spacing-0.5 text-[11px]">
                              <thead>
                                    <tr>
                                          <th />
                                          {products.map((p, i) => <th key={p.id} title={productName(model, p.id)} className="w-12 font-mono text-ink-muted">{i + 1}</th>)}
                                    </tr>
                              </thead>
                              <tbody>
                                    {products.map((row, i) => (
                                          <tr key={row.id}>
                                                <th className="sticky left-0 z-10 max-w-[200px] truncate bg-bg-card pr-2 text-left font-normal text-ink-primary" title={productName(model, row.id)}>
                                                      {i + 1}. {productName(model, row.id)}
                                                </th>
                                                {products.map((column) => {
                                                      if (row.id === column.id) return <td key={column.id} className="h-7 rounded bg-bg-panel" />;
                                                      const found = cell(row.id, column.id);
                                                      const text = !found ? '' : mode === 'chance' ? `${Math.round(found.value * 100)}%` : mode === 'lift' ? found.value.toFixed(1) : String(found.value);
                                                      const alpha = found ? Math.min(found.value / ceiling, 1) * 0.75 : 0;
                                                      const label = `${productName(model, row.id)} → ${productName(model, column.id)}: ${found ? `${(found.link.chance * 100).toFixed(1)}%, ${found.link.n} times, lift ${found.link.lift.toFixed(2)}×` : 'never together'}`;
                                                      return (
                                                            <td key={column.id} className="h-7 min-w-[3rem] rounded p-0 text-center font-mono" style={{ backgroundColor: `rgba(245, 200, 66, ${alpha * 0.7})` }}>
                                                                  <button type="button" title={label} aria-label={label} onClick={() => open(row.id, column.id)}
                                                                        className={`h-7 w-full ${found && found.link.n < 10 ? 'text-ink-faint' : 'text-ink-primary'}`}>{text || '·'}</button>
                                                            </td>
                                                      );
                                                })}
                                          </tr>
                                    ))}
                              </tbody>
                        </table>
                  </div>
            </section>
      );
}
