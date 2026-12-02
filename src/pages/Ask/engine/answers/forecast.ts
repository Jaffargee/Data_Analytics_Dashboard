import { addDays, formatDay } from '@/pages/TimeSeries/utils/series';
import { forecast, history } from '../forecast';
import { isLineFilter, lineMatches, monthEnd, monthStart, select, totals, allTime, daysBetween, type Filters } from '../query';
import type { Sale } from '../model';
import type { Answer, Block } from '../types';
import { count, money, pct, shortMoney } from '../text';
import { emptyAnswer, scopeText, understood, type Ctx } from './common';

export function forecastAnswer(ctx: Ctx): Answer {
      const { model, intent } = ctx;
      const { filters } = intent;
      const unitsMode = intent.metric === 'units';
      const profitMode = intent.metric === 'profit';
      const byLine = isLineFilter(filters);
      const measure = unitsMode ? 'items sold' : profitMode ? 'gross profit' : 'revenue';
      const get = (s: Sale) => {
            if (byLine) return s.lines.filter((l) => lineMatches(l, filters)).reduce((a, l) => a + (unitsMode ? (l.item.adjustment ? 0 : l.qty) : profitMode ? l.profit : l.total), 0);
            if (unitsMode) return s.lines.reduce((a, l) => a + (l.item.adjustment ? 0 : l.qty), 0);
            return profitMode ? s.lines.reduce((a, l) => a + l.profit, 0) : s.total;
      };
      const scoped = select(model, allTime(model), filters);
      const series = history(model, scoped, get);
      const fmt = (v: number) => (unitsMode ? count(Math.round(v)) : money(Math.round(v / 100) * 100));

      const horizon = intent.horizon;
      const f = forecast(series, horizon);
      if (!f) return emptyAnswer(`Forecast${scopeText(intent)}`, intent, `There is not enough history to forecast ${measure} ${intent.horizonLabel} honestly. A forecast needs about ${70 + horizon + 14} days of data so its accuracy can be tested, and there are ${series.length}.`, ['How did the last 30 days go?']);
      if (series.slice(-56).filter((p) => p.value !== 0).length < 8) return emptyAnswer(`Forecast${scopeText(intent)}`, intent, `${scopeText(intent).replace(' for ', '')} has sold on too few recent days to forecast reliably.`);

      const last = series[series.length - 1].day;
      const labels = [...series.slice(-45).map((p) => p.day), ...f.daily.map((p) => p.day)];
      const blocks: Block[] = [{
            type: 'chart', heading: `Recent ${measure} and the forecast`,
            chart: {
                  type: 'line', kind: unitsMode ? 'count' : 'money', labels: labels.map((d) => formatDay(d, { day: 'numeric', month: 'short' })),
                  series: [
                        { name: 'Actual', data: [...series.slice(-45).map((p) => p.value), ...f.daily.map(() => null)] },
                        { name: 'Forecast', dashed: true, data: [...series.slice(-45).map((p, i, a) => (i === a.length - 1 ? p.value : null)), ...f.daily.map((p) => p.value)] },
                  ],
            },
      }];

      const rows = [[`Expected ${intent.horizonLabel}`, f.total], ['Likely range, low', f.low], ['Likely range, high', f.high]] as (string | number)[][];
      blocks.push({ type: 'table', heading: 'Forecast', columns: [{ label: 'Measure', kind: 'text' }, { label: measure[0].toUpperCase() + measure.slice(1), kind: unitsMode ? 'count' : 'money' }], rows });

      // For a calendar month, show where the month is likely to finish.
      const lines: string[] = [];
      const monthTotal = (() => {
            const from = monthStart(last); const to = monthEnd(last);
            if (to <= last || horizon < 2) return null;
            const soFar = series.filter((p) => p.day >= from).reduce((a, p) => a + p.value, 0);
            const rest = f.daily.filter((p) => p.day <= to).reduce((a, p) => a + p.value, 0);
            return { soFar, rest, to, from };
      })();
      if (monthTotal) lines.push(`${formatDay(monthTotal.from, { month: 'long' })} has ${fmt(monthTotal.soFar)} so far; with the forecast for the remaining days it would finish near ${fmt(monthTotal.soFar + monthTotal.rest)}.`);

      const accuracy = f.typicalError === null ? '' : `Tested on ${f.tests} past ${horizon}-day windows, this method’s forecasts were typically off by ${pct(f.typicalError, 0)}.`;
      const thin = f.independentTests < 6;
      return {
            title: `Forecast: ${measure}${scopeText(intent)}, ${intent.horizonLabel}`,
            understood: [...understood(intent).slice(1), `Forecast horizon: ${intent.horizonLabel} (from ${formatDay(addDays(last, 1))})`],
            headline: `${measure[0].toUpperCase() + measure.slice(1)} is expected to be about ${fmt(f.total)} over the ${intent.horizonLabel}, most likely between ${fmt(f.low)} and ${fmt(f.high)}.`,
            blocks: [...(lines.length ? [{ type: 'text', heading: 'In plain words', body: lines } as Block] : []), ...blocks],
            method: [
                  `Method chosen by testing ${f.tests > 0 ? 'seven' : ''} simple approaches on your own history: ${f.method}.`,
                  accuracy,
                  'The likely range is the 10th to 90th percentile of how past forecasts missed, so about 8 in 10 comparable periods should land inside it.',
            ].filter(Boolean),
            caveats: [
                  'A forecast continues recent behaviour. It cannot know about a supplier problem, a promotion or a holiday that is not yet in the data.',
                  ...(f.high > f.low * 4 ? ['The range is very wide because this series is lumpy: a few large orders make some periods many times bigger than others. Plan around the low end and watch it weekly.'] : []),
                  ...(thin ? [`Only about ${f.independentTests} separate windows were available to test accuracy, so treat the range as rough.`] : []),
                  ...(daysBetween(model.firstDay, model.asOf) < 365 ? ['Less than a year of history exists, so yearly seasons (such as festive periods) cannot be learned.'] : []),
                  `Forecasts use complete days up to ${formatDay(last)}.`,
            ],
            followups: ['Which products need reordering?', 'Why did revenue change?', 'What should I do now?'],
      };
}
export { shortMoney, totals };
