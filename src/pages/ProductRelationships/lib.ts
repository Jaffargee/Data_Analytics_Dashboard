import type { Pair, Product } from './types';

/**
 * Screening thresholds. They are starting points chosen for this report,
 * not statistical laws; change them here if the business needs different ones.
 */
export const MIN_TIMES = 10;
export const LINK_LIFT = 1.5;
export const APART_LIFT = 0.8;
export const ONE_BUYER_SHARE = 0.5;
export const ROOM_MARGIN = 10;
export const THIN_MARGIN = 5;

export const VERDICTS = {
      few: { label: 'Too few sales', tone: 'text-ink-faint', advice: `Fewer than ${MIN_TIMES} times together. Do not plan a promo on this yet.` },
      oneBuyer: { label: 'Mostly one buyer', tone: 'text-red-400', advice: 'One customer makes up more than half of it. Talk to that customer instead of running a general promo.' },
      apart: { label: 'Usually bought apart', tone: 'text-ink-muted', advice: 'Bought together less often than chance. A poor bundle based on this history.' },
      popular: { label: 'No strong link', tone: 'text-ink-muted', advice: 'They meet mostly because they sell often. A discount would mainly go to sales you would get anyway.' },
      bundle: { label: 'Test a bundle', tone: 'text-emerald-400', advice: 'Linked, with margin to work with. Test a small bundle offer and compare sales before and after.' },
      careful: { label: 'Pair them, small discount', tone: 'text-accent-gold', advice: 'Linked, but margin is thin. Display and recommend together; check any discount in the bundle planner.' },
      noDiscount: { label: 'Pair them, no discount', tone: 'text-orange-400', advice: 'Linked, but there is almost no margin. Cross-sell at normal price.' },
} as const;

export type VerdictKey = keyof typeof VERDICTS;

/** Margin of a set at average prices; quantities default to one unit of each. */
export function setEconomics(items: Product[], quantities: number[] = items.map(() => 1)) {
      const price = items.reduce((s, p, i) => s + p.avg_price * quantities[i], 0);
      const cost = items.reduce((s, p, i) => s + p.avg_cost * quantities[i], 0);
      return { price, cost, profit: price - cost, margin: price > 0 ? ((price - cost) / price) * 100 : 0 };
}

export function verdict(link: { n: number; lift: number; top_count: number }, margin: number): VerdictKey {
      if (link.n < MIN_TIMES) return 'few';
      if (link.top_count / link.n > ONE_BUYER_SHARE) return 'oneBuyer';
      if (link.lift < APART_LIFT) return 'apart';
      if (link.lift < LINK_LIFT) return 'popular';
      if (margin >= ROOM_MARGIN) return 'bundle';
      return margin >= THIN_MARGIN ? 'careful' : 'noDiscount';
}

/** Lower end of the 95% Wilson interval: a cautious reading of "hits out of total". */
export function cautious(hits: number, total: number) {
      if (!total) return 0;
      const z = 1.96;
      const p = hits / total;
      const centre = p + (z * z) / (2 * total);
      const spread = z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
      return Math.max(0, (centre - spread) / (1 + (z * z) / total));
}

/**
 * Effect of a percentage discount on a set, for buyers who would have bought it anyway.
 * extraNeeded is how many more sets (in %) must sell to earn the same profit as before.
 */
export function discountEffect(price: number, cost: number, discount: number) {
      const newPrice = price * (1 - discount / 100);
      const profit = price - cost;
      const newProfit = newPrice - cost;
      return {
            newPrice,
            newProfit,
            newMargin: newPrice > 0 ? (newProfit / newPrice) * 100 : 0,
            givenAway: price - newPrice,
            extraNeeded: profit > 0 && newProfit > 0 ? (profit / newProfit - 1) * 100 : null,
      };
}

export const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** A pair seen from one side: "when `from` is bought, how often is `to` bought?" */
export function orient(pair: Pair, from: number) {
      const forward = pair.a === from;
      return {
            ...pair,
            from,
            to: forward ? pair.b : pair.a,
            chance: forward ? pair.conf_ab : pair.conf_ba,
            reverse: forward ? pair.conf_ba : pair.conf_ab,
      };
}
