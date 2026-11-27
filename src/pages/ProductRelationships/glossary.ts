import { APART_LIFT, LINK_LIFT, MIN_TIMES, ONE_BUYER_SHARE, ROOM_MARGIN, THIN_MARGIN, VERDICTS } from './lib';

export const GLOSSARY: Record<string, string> = {
      'Basket': 'What counts as one purchase: one invoice, or (if you choose it) everything one named customer bought on one day.',
      'Times together': 'Number of baskets that contain all the products. Quantity does not matter: 1 piece or 50 pieces counts once.',
      'Chance': 'Out of the baskets with the first product, the share that also had the second. Example: A is in 100 baskets and 25 of them also have E, so the chance of E when A is bought is 25%. (Analysts call this "confidence".)',
      'Reverse chance': 'The same question the other way round: out of baskets with the second product, how many had the first. The two numbers are usually different.',
      'Usual chance': 'How often the second product appears in all baskets, whether or not the first one is there.',
      'Lift': `Chance ÷ usual chance. 1× means the first product makes no difference. 3× means the second is bought 3 times as often when the first is in the basket. This report calls ${LINK_LIFT}× or more a link, and under ${APART_LIFT}× "bought apart". It is the same in both directions.`,
      'Cautious chance': 'A lower, safer reading of the chance (95% Wilson lower bound). 2 out of 4 and 200 out of 400 are both 50%, but the first is far less certain, so its cautious figure is much lower. Repeat orders from the same customers can still make it optimistic.',
      'Share of all baskets': 'Baskets with all the products ÷ all baskets. Shows how big the opportunity is. (Analysts call this "support".)',
      'Buyers': 'Different named customers who bought them together. Shared accounts (walk-in and the other two accounts used for many people) are not counted as a buyer.',
      'Top buyer %': `Share of the times together that came from the single biggest named customer. Over ${ONE_BUYER_SHARE * 100}% is flagged.`,
      'Months': 'Number of calendar months in which it happened. More months means a steadier habit, not a one-off.',
      'Last 60 days': 'Times together in the 60 days up to the end date. Zero may mean the pattern has stopped, or a product ran out.',
      'Set margin': 'Profit ÷ price for one unit of each product, using average selling price and the cost saved on each sale line in the period.',
      'Suggestion': `A screening label, not an order. Needs at least ${MIN_TIMES} times together. Margin ${ROOM_MARGIN}% or more: room to test a bundle; ${THIN_MARGIN}–${ROOM_MARGIN}%: be careful; under ${THIN_MARGIN}%: no discount.`,
      ...Object.fromEntries(Object.values(VERDICTS).map((v) => [v.label, v.advice])),
      'What this cannot tell you': 'It shows what was bought together in the past, not why, and not that a promo will raise sales. Stock-outs, new arrivals and large reseller orders all affect it. Large orders contain many products, which pushes many pairs up together: use "Skip baskets over" to see the result without them. Returns made on a separate invoice are not subtracted. The only proof for a promo is to test it and compare.',
};
