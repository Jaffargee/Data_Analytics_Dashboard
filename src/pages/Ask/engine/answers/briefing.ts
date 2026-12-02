import { findings } from '../findings';
import { lastDays, previousPeriod, covered, select, totals } from '../query';
import type { Answer } from '../types';
import { kpis, sharedCaveats, trendChart, type Ctx } from './common';
import { forecast, history } from '../forecast';
import { allTime } from '../query';
import { money, plural, shortMoney } from '../text';
import { formatDay } from '@/pages/TimeSeries/utils/series';

export function briefing(ctx: Ctx): Answer {
      const { model } = ctx;
      const period = lastDays(model, 28);
      const prev = previousPeriod(period);
      const now = totals(select(model, period), {}, period);
      const was = covered(model, prev) ? totals(select(model, prev), {}, prev) : null;
      const list = findings(model);
      const urgent = list.filter((f) => f.severity === 'urgent' || f.severity === 'important');
      const f = forecast(history(model, select(model, allTime(model)), (s) => s.total), 30);

      return {
            title: 'Business briefing',
            understood: [`Everything in your data, up to ${formatDay(model.asOf)} (the last complete day)`, 'Recent performance uses the last 28 days'],
            headline: urgent.length
                  ? `${plural(urgent.length, 'thing')} need attention. Top priority: ${urgent[0].title.charAt(0).toLowerCase() + urgent[0].title.slice(1)}.${f ? ` Revenue is expected to be about ${shortMoney(f.total)} over the next 30 days.` : ''}`
                  : `Nothing urgent found.${f ? ` Revenue is expected to be about ${shortMoney(f.total)} over the next 30 days.` : ''}`,
            blocks: [
                  { type: 'kpis', items: kpis(now, was) },
                  { type: 'chart', heading: 'Revenue, last 28 days', chart: trendChart(ctx, period, {}) },
                  { type: 'findings', heading: 'What to act on, biggest first', items: list },
            ],
            method: ['Each finding is found by rules written in the app (stock cover, days since last sale, customer buying gaps, margin and cost changes, data checks) and ranked by urgency, then by the naira at stake.', 'The figure shown for each is the amount at stake in that finding’s own terms, so findings are not added together.'],
            caveats: [...sharedCaveats(model, period).filter((c) => !c.includes('starts on')), 'Findings point to where to look. Rules cannot see events outside the data, so use your judgement before acting.'],
            followups: ['Which products need reordering?', 'Which customers stopped buying?', 'What will revenue be in the next 30 days?', 'Why did revenue change in the last 28 days?'],
      };
}
export { money };
