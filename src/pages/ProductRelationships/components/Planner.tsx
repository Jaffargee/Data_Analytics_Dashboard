import { useState } from 'react';
import { fmt, fmtCurrency } from '@/lib/utils/formatters';
import { discountEffect, pairKey, setEconomics } from '../lib';
import { productName, type Model } from '../model';
import { CARD_CLASS, FIELD_CLASS, ProductSelect } from './shared';

const MAX_PRODUCTS = 4;

function history(model: Model, ids: number[]) {
      if (ids.length < 2) return null;
      if (ids.length === 2) {
            const n = model.pairs.get(pairKey(ids[0], ids[1]))?.n ?? 0;
            return `Bought together in ${fmt(n)} baskets in this period.`;
      }
      const wanted = [...ids].sort((a, b) => a - b).join('-');
      const group = model.data.groups.find((g) => g.ids.join('-') === wanted);
      return group
            ? `All ${ids.length} were bought together in ${fmt(group.n)} baskets in this period.`
            : `All ${ids.length} were bought together fewer than ${model.data.meta.min_count} times in this period, so history gives little support for this set.`;
}

export function Planner({ model, ids, setIds }: { model: Model; ids: number[]; setIds: (ids: number[]) => void }) {
      const [quantities, setQuantities] = useState<Record<number, number>>({});
      const [discount, setDiscount] = useState(0);
      const chosen = ids.filter((id) => model.products.has(id));
      const items = chosen.map((id) => model.products.get(id)!);
      const units = items.map((p) => quantities[p.id] ?? 1);
      const base = setEconomics(items, units);
      const effect = discountEffect(base.price, base.cost, discount);
      const sets = items.length ? Math.max(0, Math.floor(Math.min(...items.map((p, i) => p.stock / units[i])))) : 0;
      const result = [
            { label: 'Normal price per set', value: fmtCurrency(base.price), sub: `Cost ${fmtCurrency(base.cost)}` },
            { label: 'Normal profit per set', value: fmtCurrency(base.profit), sub: `${base.margin.toFixed(1)}% margin` },
            { label: 'Bundle price', value: fmtCurrency(effect.newPrice), sub: `Customer saves ${fmtCurrency(effect.givenAway)}` },
            { label: 'Bundle profit per set', value: fmtCurrency(effect.newProfit), sub: `${effect.newMargin.toFixed(1)}% margin` },
      ];

      return (
            <div className="space-y-4">
                  <section className={CARD_CLASS}>
                        <h2 className="font-display font-semibold text-sm text-ink-primary">Bundle planner</h2>
                        <p className="text-xs text-ink-muted">Pick 2 to {MAX_PRODUCTS} products, set how many of each go in one set, then try a discount.</p>
                        {items.map((p, i) => (
                              <div key={p.id} className="flex flex-wrap items-end gap-3 text-xs">
                                    <ProductSelect model={model} label={`Product ${i + 1}`} empty="Remove" value={p.id} exclude={chosen}
                                          onChange={(id) => setIds(id === null ? chosen.filter((x) => x !== p.id) : chosen.map((x) => (x === p.id ? id : x)))} />
                                    <label className="flex flex-col gap-1 text-ink-muted">
                                          Quantity
                                          <input type="number" min={1} step={1} className={`${FIELD_CLASS} w-24`} value={units[i]}
                                                onChange={(e) => setQuantities({ ...quantities, [p.id]: Math.max(1, Math.floor(Number(e.target.value)) || 1) })} />
                                    </label>
                                    <span className="pb-2 text-ink-muted">
                                          Avg price {fmtCurrency(p.avg_price)} · avg cost {fmtCurrency(p.avg_cost)} · usual quantity {fmt(p.typical_qty)} · stock now {fmt(p.stock)}
                                    </span>
                              </div>
                        ))}
                        {chosen.length < MAX_PRODUCTS && (
                              <div className="w-fit max-w-full">
                                    <ProductSelect model={model} label="Add a product" empty="Choose a product" value={null} exclude={chosen}
                                          onChange={(id) => id !== null && setIds([...chosen, id])} />
                              </div>
                        )}
                  </section>

                  {items.length >= 2 && (
                        <section className={CARD_CLASS}>
                              <p className="text-sm text-ink-primary">{items.map((p) => productName(model, p.id)).join(' + ')}</p>
                              <p className="text-xs text-ink-muted">{history(model, chosen)} Current stock is enough for {fmt(sets)} sets.</p>
                              <label className="flex flex-col gap-1 text-xs text-ink-muted">
                                    Discount on the set: {discount}%
                                    <input type="range" min={0} max={25} step={0.5} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="max-w-md" />
                              </label>
                              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                                    {result.map((r) => (
                                          <div key={r.label} className="rounded-lg border border-bg-border bg-bg-panel p-3">
                                                <p className="text-xs text-ink-muted">{r.label}</p>
                                                <p className="font-mono text-lg text-ink-primary">{r.value}</p>
                                                <p className="text-xs text-ink-faint">{r.sub}</p>
                                          </div>
                                    ))}
                              </div>
                              <div className="rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-3 text-sm text-ink-primary" aria-live="polite">
                                    {base.profit <= 0
                                          ? 'At average prices this set already makes no profit. Do not discount it.'
                                          : effect.extraNeeded === null
                                                ? `At ${discount}% off, each set makes no profit. The discount must stay below ${base.margin.toFixed(1)}%.`
                                                : discount === 0
                                                      ? `The most you can discount before making no profit is ${base.margin.toFixed(1)}%.`
                                                      : `To earn the same total profit, you need ${fmt(effect.extraNeeded, 0)}% more sets than you would have sold without the discount. For every 100 sets, that is about ${fmt(100 + effect.extraNeeded, 0)}. People who already buy this set also get the discount.`}
                              </div>
                              <p className="text-xs text-ink-faint">
                                    Uses period averages, not today's price list. Check current cost and selling price before launching. Transport, staff and advertising costs are not included.
                              </p>
                        </section>
                  )}
            </div>
      );
}
