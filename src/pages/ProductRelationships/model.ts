import { cautious, orient, pairKey, setEconomics, verdict } from './lib';
import type { Column } from '../CapitalReport/components/ReportTable';
import type { Pair, Product, Relationships } from './types';

export interface Model {
      data: Relationships;
      products: Map<number, Product>;
      pairs: Map<string, Pair>;
}

export function buildModel(data: Relationships): Model {
      return {
            data,
            products: new Map(data.products.map((p) => [p.id, p])),
            pairs: new Map(data.pairs.map((p) => [pairKey(p.a, p.b), p])),
      };
}

export const productName = (model: Model, id: number) => model.products.get(id)?.name.trim() ?? `#${id}`;

/** A row for "when `from` is bought, how often is `to` bought?" */
export function linkRow(model: Model, pair: Pair, from: number) {
      const link = orient(pair, from);
      const first = model.products.get(link.from)!;
      const second = model.products.get(link.to)!;
      const { margin } = setEconomics([first, second]);
      return {
            ...link,
            fromName: productName(model, link.from),
            toName: productName(model, link.to),
            fromBaskets: first.baskets,
            usual: second.support,
            cautious: cautious(link.n, first.baskets),
            margin,
            verdict: verdict(link, margin),
      };
}

export type LinkRow = ReturnType<typeof linkRow>;

/** The numeric and suggestion columns shared by the lookup and pair tables. */
export const linkColumns: Column<LinkRow>[] = [
      { header: 'Times together', value: (r) => r.n },
      { header: 'Chance', value: (r) => r.chance * 100, format: (r) => `${(r.chance * 100).toFixed(1)}%` },
      { header: 'Cautious chance', value: (r) => r.cautious * 100, format: (r) => `${(r.cautious * 100).toFixed(1)}%` },
      { header: 'Usual chance', value: (r) => r.usual * 100, format: (r) => `${(r.usual * 100).toFixed(1)}%` },
      { header: 'Lift', value: (r) => r.lift, format: (r) => `${r.lift.toFixed(2)}×` },
      { header: 'Reverse chance', value: (r) => r.reverse * 100, format: (r) => `${(r.reverse * 100).toFixed(1)}%` },
      { header: 'Set margin', value: (r) => r.margin, format: (r) => `${r.margin.toFixed(1)}%` },
      { header: 'Buyers', value: (r) => r.buyers },
      { header: 'Top buyer %', value: (r) => (r.top_count / r.n) * 100, format: (r) => `${((r.top_count / r.n) * 100).toFixed(0)}%` },
      { header: 'Months', value: (r) => r.months },
      { header: 'Last 60 days', value: (r) => r.last60 },
];
