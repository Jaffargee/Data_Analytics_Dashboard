// Reads a question into a topic, period, filters and named things. No AI service involved:
// the rules are written out here so a wrong reading can be shown to the user and fixed.
import Fuse from 'fuse.js';
import { addDays } from '@/pages/TimeSeries/utils/series';
import type { Model } from './model';
import { WEEKDAY_NAMES, allTime, lastDays, monthEnd, monthStart, rangeLabel, type Dimension, type Filters, type Period } from './query';
import { methodLabel } from '@/pages/TimeSeries/utils/day';

export type Topic =
      | 'briefing' | 'forecast' | 'why' | 'stock' | 'lapsed' | 'ranking' | 'compare'
      | 'timing' | 'payments' | 'pricing' | 'product' | 'customer' | 'performance';

export type Metric = 'revenue' | 'profit' | 'units' | 'margin' | 'sales';

export interface Intent {
      raw: string;
      topic: Topic;
      period: Period;
      periodStated: boolean;
      /** Second period for comparisons. */
      versus?: Period;
      filters: Filters;
      /** Plain-language description of each filter, for the "how I read it" line. */
      filterText: string[];
      product?: number;
      customer?: number;
      dimension: Dimension;
      dimensionStated: boolean;
      metric: Metric;
      ascending: boolean;
      limit: number;
      horizon: number;
      horizonLabel: string;
      stockKind: 'reorder' | 'dead' | 'overstock' | 'all';
      notes: string[];
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WORD_NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30 };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const has = (q: string, ...words: string[]) => words.some((w) => new RegExp(`\\b${w}`).test(q));

function numberIn(q: string, re: RegExp): number | null {
      const m = q.match(re);
      if (!m) return null;
      const v = m[1];
      return WORD_NUMBERS[v] ?? Number(v);
}

export function parsePeriod(q: string, model: Model): { period: Period; stated: boolean; versus?: Period } {
      const today = model.today;
      const yesterday = addDays(today, -1);
      const single = (from: string, to: string, label: string): Period => ({ from, to, label });
      const clamp = (from: string, to: string) => (to > model.lastSaleDay ? model.lastSaleDay : to) >= from ? { from, to: to > model.lastSaleDay ? model.lastSaleDay : to } : { from, to };

      // "november vs october"
      const named = [...q.matchAll(new RegExp(`\\b(${MONTHS.join('|')})(?:\\s+(20\\d\\d))?`, 'g'))];
      const monthPeriod = (name: string, year?: string): Period => {
            const idx = MONTHS.indexOf(name);
            const y = year ? Number(year) : Number(today.slice(0, 4)) - (idx > Number(today.slice(5, 7)) - 1 ? 1 : 0);
            const from = `${y}-${String(idx + 1).padStart(2, '0')}-01`;
            const c = clamp(from, monthEnd(from));
            return single(c.from, c.to, rangeLabel(c.from, c.to));
      };
      if (named.length >= 2 && /\b(vs|versus|compared|compare|against|than|and)\b/.test(q)) {
            return { period: monthPeriod(named[0][1], named[0][2]), versus: monthPeriod(named[1][1], named[1][2]), stated: true };
      }
      if (named.length === 1) return { period: monthPeriod(named[0][1], named[0][2]), stated: true };

      if (/\btoday\b/.test(q)) return { period: single(today, today, `today (${rangeLabel(today, today)}, so far)`), stated: true };
      if (/\byesterday\b/.test(q)) return { period: single(yesterday, yesterday, `yesterday (${rangeLabel(yesterday, yesterday)})`), stated: true };
      if (/\b(all time|ever|overall|since (the )?start|whole history|entire)\b/.test(q)) return { period: allTime(model), stated: true };

      const n = numberIn(q, /\b(?:last|past|previous)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty)\s+days?\b/);
      if (n) return { period: lastDays(model, n), stated: true };
      const w = numberIn(q, /\b(?:last|past|previous)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+weeks?\b/);
      if (w) return { period: lastDays(model, w * 7), stated: true };
      const m = numberIn(q, /\b(?:last|past|previous)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+months?\b/);
      if (m) return { period: lastDays(model, m * 30), stated: true };

      if (/\bthis week\b/.test(q)) {
            const from = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
            return { period: single(from, today, `this week (${rangeLabel(from, today)}, so far)`), stated: true };
      }
      if (/\blast week\b/.test(q)) {
            const thisMonday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
            const from = addDays(thisMonday, -7);
            return { period: single(from, addDays(from, 6), `last week (${rangeLabel(from, addDays(from, 6))})`), stated: true };
      }
      if (/\bthis month\b/.test(q)) {
            const from = monthStart(today);
            return { period: single(from, today, `this month (${rangeLabel(from, today)}, so far)`), stated: true };
      }
      if (/\blast month\b/.test(q)) {
            const end = addDays(monthStart(today), -1);
            const from = monthStart(end);
            return { period: single(from, end, `last month (${rangeLabel(from, end)})`), stated: true };
      }
      if (/\bthis year\b/.test(q)) {
            const from = `${today.slice(0, 4)}-01-01`;
            const c = clamp(model.firstDay > from ? model.firstDay : from, today);
            return { period: single(c.from, c.to, `this year (${rangeLabel(c.from, c.to)})`), stated: true };
      }
      if (/\b(recent|lately|recently|currently|now)\b/.test(q)) return { period: lastDays(model, 28), stated: true };
      return { period: lastDays(model, 30), stated: false };
}

function parseHorizon(q: string): { days: number; label: string } {
      const d = numberIn(q, /\bnext\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty)\s+days?\b/);
      if (d) return { days: Math.min(d, 60), label: `next ${d} days` };
      const w = numberIn(q, /\bnext\s+(\d+|one|two|three|four)\s+weeks?\b/);
      if (w) return { days: Math.min(w * 7, 60), label: `next ${w} weeks` };
      if (/\b(next|coming) month\b/.test(q) || /\bmonth\b/.test(q)) return { days: 30, label: 'next 30 days' };
      if (/\btomorrow\b/.test(q)) return { days: 1, label: 'tomorrow' };
      if (/\bnext week\b|\bweek\b/.test(q)) return { days: 7, label: 'next 7 days' };
      return { days: 30, label: 'next 30 days' };
}

function matchEntities(q: string, model: Model) {
      const words = norm(q);
      const padded = ` ${words} `;
      const remove = (s: string) => words.replace(s, ' ');
      let rest = words;
      let product: number | undefined;
      let customer: number | undefined;

      // Longest full name contained in the question wins.
      const items = [...model.items.values()].filter((i) => !i.adjustment).map((i) => ({ id: i.id, n: norm(i.name) })).filter((i) => i.n.length > 2);
      const full = items.filter((i) => padded.includes(` ${i.n} `)).sort((a, b) => b.n.length - a.n.length)[0];
      if (full) { product = full.id; rest = remove(full.n); }

      const custs = [...model.customers.values()].filter((c) => !c.catchAll && c.firstDay).map((c) => ({ id: c.id, n: norm(c.name) })).filter((c) => c.n.length > 2);
      const fullC = custs.filter((c) => padded.includes(` ${c.n} `)).sort((a, b) => b.n.length - a.n.length)[0];
      if (fullC) { customer = fullC.id; rest = rest.replace(fullC.n, ' '); }

      // Looser match for typos or partial names, only when the question names a thing.
      const cue = /\b(product|item|sell|selling|sold|stock|price|priced|cost|customer|client|buyer|buys|bought|about|for|of)\b/.test(words);
      if (cue && (product === undefined || customer === undefined)) {
            const stop = new Set(['the', 'a', 'an', 'is', 'are', 'was', 'what', 'how', 'why', 'who', 'which', 'when', 'do', 'does', 'did', 'to', 'in', 'on', 'my', 'me', 'i', 'and', 'or', 'last', 'this', 'next', 'days', 'day', 'week', 'month', 'much', 'many', 'top', 'best', 'sales', 'sale', 'revenue', 'profit', 'about', 'for', 'of', 'tell', 'show', 'give', 'should', 'we', 'it', 'its', 'with', 'by', 'from', 'will', 'be', 'than', 'more', 'less', 'product', 'products', 'item', 'items', 'customer', 'customers', 'stock', 'price', 'prices', 'cost', 'sell', 'selling', 'sold', 'buy', 'bought', 'margin', 'forecast', 'predict', 'units', 'perform', 'performing', 'performance', 'trend', 'dead', 'low', 'reorder', 'restock', 'discount', 'discounts', 'below', 'loss', 'need', 'needs', 'running', 'out', 'idle', 'slow', 'moving', 'overstock', 'clearance', 'timing', 'payment', 'payments', 'forecast', 'compare', 'versus', 'tier', 'tiers', 'category', 'categories', 'weekday', 'hour', 'busiest', 'quiet', 'lapsed', 'churn', 'stopped', 'buying', 'good', 'bad', 'worst', 'bottom', 'highest', 'lowest', 'best', 'biggest']);
            const kept = rest.split(' ').filter((w) => w.length > 2 && !stop.has(w) && !MONTHS.includes(w) && !WEEKDAY_NAMES.map((d) => d.toLowerCase()).includes(w) && !/^\d+$/.test(w)).join(' ');
            if (kept.length >= 3) {
                  if (product === undefined) {
                        const fuse = new Fuse(items, { keys: ['n'], threshold: 0.25, ignoreLocation: true });
                        const hit = fuse.search(kept)[0];
                        if (hit) product = hit.item.id;
                  }
                  if (product === undefined && customer === undefined) {
                        const fuse = new Fuse(custs, { keys: ['n'], threshold: 0.25, ignoreLocation: true });
                        const hit = fuse.search(kept)[0];
                        if (hit) customer = hit.item.id;
                  }
            }
      }
      return { product, customer };
}

export function parseQuestion(raw: string, model: Model): Intent {
      const q = norm(raw);
      const notes: string[] = [];
      const { period, stated, versus } = parsePeriod(q, model);
      const filters: Filters = {};
      const filterText: string[] = [];
      const { product, customer } = matchEntities(q, model);

      if (product !== undefined) { filters.itemIds = new Set([product]); filterText.push(`product: ${model.items.get(product)!.name}`); }
      if (customer !== undefined) { filters.customerIds = new Set([customer]); filterText.push(`customer: ${model.customers.get(customer)!.name}`); }

      const cats = model.categories.filter((c) => new RegExp(`\\b${norm(c)}s?\\b`).test(q));
      if (cats.length && product === undefined) { filters.categories = new Set(cats); filterText.push(`category: ${cats.join(', ')}`); }

      const tiers = ['entry', 'core', 'mid', 'premium', 'luxury', 'ultra'].filter((t) => new RegExp(`\\b${t}\\b`).test(q));
      if (tiers.length) { filters.tiers = new Set(tiers.map((t) => t.toUpperCase())); filterText.push(`price tier: ${tiers.join(', ')}`); }

      const methodHits = model.methods.filter((m) => {
            const label = norm(methodLabel(m));
            return new RegExp(`\\b${label.split(' ')[0]}\\b`).test(q);
      });
      if (methodHits.length) { filters.methods = new Set(methodHits); filterText.push(`paid by: ${methodHits.map(methodLabel).join(', ')}`); }

      const days = WEEKDAY_NAMES.map((d, i) => [d.toLowerCase(), i] as const).filter(([d]) => new RegExp(`\\b${d}s?\\b`).test(q));
      if (days.length && !/\b(which|what|best|worst|busiest|slowest) (day|weekday)/.test(q)) { filters.weekdays = new Set(days.map(([, i]) => i)); filterText.push(`on ${days.map(([d]) => d + 's').join(', ')}`); }

      const types = ([['reseller', 'RESELLER'], ['retailer', 'RETAILER'], ['end user', 'END_USER']] as const).filter(([k]) => q.includes(k));
      if (types.length) { filters.customerTypes = new Set(types.map(([, v]) => v)); filterText.push(`customer type: ${types.map(([k]) => k).join(', ')}`); }

      const sp = model.salespeople.filter((s) => s.length > 1 && new RegExp(`\\b${norm(s)}\\b`).test(q) && !/^(bb)$/.test(norm(s)) || (norm(s) === 'bb' && /\bsalesperson bb\b|\bby bb\b/.test(q)));
      if (sp.length) { filters.salespeople = new Set(sp); filterText.push(`salesperson: ${sp.join(', ')}`); }

      // Topic: the first rule that matches wins, most specific first.
      let topic: Topic = 'performance';
      const stockWords = has(q, 'stock', 'reorder', 're order', 'restock', 'inventory', 'run out', 'running out', 'dead', 'overstock', 'clearance', 'clear ', 'slow moving', 'slow mover', 'buy more', 'order more', 'purchase');
      if (!raw.trim() || has(q, 'briefing', 'brief me', 'what should i do', 'what do i do', 'what needs', 'action', 'priorit', 'recommend', 'health', 'insight', 'everything', 'full report', 'whole business', 'how is the business', 'how is my business', 'how are we doing', 'hows my', 'how s my', 'hows the business', 'business', 'problems', 'issues', 'opportunit', 'risk')) topic = 'briefing';
      else if (has(q, 'forecast', 'predict', 'projection', 'project ', 'expect', 'will ', 'going to', 'next ', 'tomorrow', 'estimate') && !stockWords) topic = 'forecast';
      else if (has(q, 'lapsed', 'churn', 'stopped buying', 'stop buying', 'gone quiet', 'quiet', 'lost customers', 'at risk', 'win back', 'come back', 'not bought', 'haven t bought', 'inactive customers')) topic = 'lapsed';
      else if (stockWords && product === undefined) topic = 'stock';
      else if (has(q, 'why', 'reason', 'cause', 'driver', 'drove', 'explain', 'what happened', 'how come', 'behind') ) topic = 'why';
      else if (versus || has(q, 'compare', 'versus', ' vs ', 'against', 'difference between')) topic = 'compare';
      else if ((has(q, 'pric') && !has(q, 'tier')) || has(q, 'discount', 'below cost', 'sold at a loss', 'losing money')) { if (product === undefined || has(q, 'discount', 'below cost')) topic = 'pricing'; }
      else if (has(q, 'when', 'busiest', 'slowest', 'peak', 'hour', 'time of day', 'weekday', 'day of the week', 'which day', 'best day', 'worst day', 'quiet day', 'rush')) topic = 'timing';
      else if (has(q, 'payment', 'paid', 'bank', 'cash', 'moniepoint', 'stanbic', 'transfer', 'access bank')) topic = 'payments';
      else if (has(q, 'top', 'best', 'worst', 'most', 'least', 'biggest', 'largest', 'highest', 'lowest', 'rank', 'which', 'who ', 'leading', 'bottom', 'smallest')) topic = 'ranking';
      else if (product !== undefined) topic = 'product';
      else if (customer !== undefined) topic = 'customer';
      if (topic === 'ranking' && product !== undefined && !has(q, 'customer', 'buyer', 'client')) topic = 'product';
      if (topic === 'ranking' && customer !== undefined && !has(q, 'product', 'item')) topic = 'customer';
      if (topic === 'stock' && !stockWords) topic = 'performance';
      if (topic === 'timing' && /\bforecast|predict/.test(q)) topic = 'forecast';

      let dimension: Dimension = 'product';
      let dimensionStated = true;
      if (has(q, 'customer', 'buyer', 'client', 'who ')) dimension = 'customer';
      else if (has(q, 'categor')) dimension = 'category';
      else if (has(q, 'tier')) dimension = 'tier';
      else if (has(q, 'payment', 'bank')) dimension = 'method';
      else if (has(q, 'salesperson', 'staff', 'cashier')) dimension = 'salesperson';
      else if (has(q, 'weekday', 'day of the week', 'which day', 'best day', 'worst day')) dimension = 'weekday';
      else if (has(q, 'hour', 'time of day')) dimension = 'hour';
      else if (/\b(by|per|each|which|every) month\b|\bmonthly\b/.test(q)) dimension = 'month';
      else if (/\b(by|per|each|which|every) week\b|\bweekly\b/.test(q)) dimension = 'week';
      else if (/\b(by|per|each|which|every) day\b|\bdaily\b/.test(q)) dimension = 'day';
      else if (has(q, 'product', 'item', 'fabric', 'sell', 'sold')) dimension = 'product';
      else dimensionStated = false;

      if (topic === 'performance' && product === undefined && customer === undefined && (dimension !== 'product' && dimensionStated || /\b(products?|items)\b/.test(q))) topic = 'ranking';
      let metric: Metric = 'revenue';
      if (has(q, 'margin')) metric = 'margin';
      else if (has(q, 'profit', 'earn', 'made')) metric = 'profit';
      else if (has(q, 'units', 'quantity', 'pieces', 'how many', 'volume', 'yards', 'bundles')) metric = 'units';
      else if (has(q, 'transactions', 'number of sales', 'orders', 'visits', 'frequent', 'often')) metric = 'sales';

      if (topic === 'forecast' && product !== undefined && metric === 'revenue' && !/\b(revenue|income|money|naira|profit|worth|value)\b/.test(q)) metric = 'units';
      const ascending = has(q, 'worst', 'least', 'lowest', 'bottom', 'smallest', 'slowest', 'weakest', 'fewest');
      const limit = numberIn(q, /\b(?:top|best|worst|bottom|first)\s+(\d+|five|ten|twenty|three)\b/) ?? 10;
      const horizon = parseHorizon(q);

      const stockKind = has(q, 'dead', 'not selling', 'stuck', 'clearance', 'clear ') ? 'dead'
            : has(q, 'overstock', 'too much', 'excess') ? 'overstock'
            : has(q, 'reorder', 're order', 'restock', 'run out', 'running out', 'buy more', 'order more', 'low') ? 'reorder' : 'all';

      if (versus && topic !== 'compare') notes.push('Two periods were named, so they are compared.');
      return {
            raw, topic, period, periodStated: stated, versus, filters, filterText, product, customer, dimension, dimensionStated, metric, ascending,
            limit: Math.max(1, Math.min(limit, 30)), horizon: horizon.days, horizonLabel: horizon.label, stockKind, notes,
      };
}
