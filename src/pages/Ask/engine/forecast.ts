// Forecasts are chosen by back-testing simple methods on this business's own history.
import { addDays, mean, median } from '@/pages/TimeSeries/utils/series';
import { eachDay, daysBetween } from './query';
import { weekdayOf, type Model, type Sale } from './model';

export interface DailyPoint { day: string; value: number }

export function dailySeries(sales: Sale[], from: string, to: string, get: (s: Sale) => number): DailyPoint[] {
      const sums = new Map<string, number>();
      for (const s of sales) if (s.day >= from && s.day <= to) sums.set(s.day, (sums.get(s.day) ?? 0) + get(s));
      return eachDay(from, to).map((day) => ({ day, value: sums.get(day) ?? 0 }));
}

type Method = { name: string; predict: (history: DailyPoint[], day: string) => number };

const tail = (h: DailyPoint[], n: number) => h.slice(-n).map((p) => p.value);
const avg = (v: number[]) => mean(v) ?? 0;

/** How each weekday compares with the average day over recent weeks (1 = average). */
function weekdayFactor(history: DailyPoint[], day: string) {
      const recent = history.slice(-84);
      const overall = avg(recent.map((p) => p.value));
      const same = recent.filter((p) => weekdayOf(p.day) === weekdayOf(day)).map((p) => p.value);
      if (!overall || same.length < 4) return 1;
      // Pulled halfway to 1: a dozen examples per weekday is little evidence.
      return 1 + (avg(same) / overall - 1) * 0.5;
}

function smoothed(history: DailyPoint[], alpha: number) {
      let level = avg(history.slice(0, 14).map((p) => p.value));
      for (const p of history.slice(14)) level = alpha * p.value + (1 - alpha) * level;
      return level;
}

export const METHODS: Method[] = [
      { name: 'average of the last 14 days', predict: (h) => avg(tail(h, 14)) },
      { name: 'average of the last 28 days', predict: (h) => avg(tail(h, 28)) },
      { name: 'average of the last 56 days', predict: (h) => avg(tail(h, 56)) },
      { name: 'typical (median) day of the last 56 days', predict: (h) => median(tail(h, 56)) ?? 0 },
      { name: '28-day level adjusted for weekday', predict: (h, d) => avg(tail(h, 28)) * weekdayFactor(h, d) },
      { name: 'smoothed recent level adjusted for weekday', predict: (h, d) => smoothed(h, 0.1) * weekdayFactor(h, d) },
      { name: 'average of all history', predict: (h) => avg(h.map((p) => p.value)) },
];

const MIN_TRAIN = 70;

function backtest(series: DailyPoint[], method: Method, horizon: number) {
      const ratios: number[] = [];
      const errors: number[] = [];
      for (let origin = MIN_TRAIN; origin + horizon <= series.length; origin += 7) {
            const history = series.slice(0, origin);
            let predicted = 0; let actual = 0;
            for (let i = 0; i < horizon; i++) {
                  predicted += method.predict(history, series[origin + i].day);
                  actual += series[origin + i].value;
            }
            if (predicted > 0 && actual > 0) {
                  ratios.push(actual / predicted);
                  errors.push(Math.abs(actual - predicted) / actual);
            }
      }
      return { ratios, errors };
}

const quantile = (values: number[], q: number) => {
      const s = [...values].sort((a, b) => a - b);
      const at = (s.length - 1) * q;
      const lo = Math.floor(at);
      return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo);
};

export interface Forecast {
      horizon: number;
      method: string;
      daily: DailyPoint[];
      total: number;
      low: number;
      high: number;
      /** Median absolute error of past forecasts of this length, in %. */
      typicalError: number | null;
      tests: number;
      /** Roughly how many of the tests do not overlap each other. */
      independentTests: number;
}

/**
 * Forecast the next `horizon` days. Returns null with under ~12 weeks of history,
 * because accuracy could not be tested.
 */
export function forecast(series: DailyPoint[], horizon: number): Forecast | null {
      if (series.length < MIN_TRAIN + horizon + 14) return null;
      const scored = METHODS.map((m) => ({ m, ...backtest(series, m, horizon) })).filter((s) => s.errors.length >= 4);
      if (!scored.length) return null;
      scored.sort((a, b) => median(a.errors)! - median(b.errors)!);
      const best = scored[0];
      const last = series[series.length - 1].day;
      const daily = Array.from({ length: horizon }, (_, i) => {
            const day = addDays(last, i + 1);
            return { day, value: best.m.predict(series, day) };
      });
      const total = daily.reduce((a, p) => a + p.value, 0);
      return {
            horizon, method: best.m.name, daily, total,
            // The range comes from how far reality landed from past forecasts (10th to 90th percentile).
            low: total * Math.min(1, quantile(best.ratios, 0.1)),
            high: total * Math.max(1, quantile(best.ratios, 0.9)),
            typicalError: median(best.errors)! * 100,
            tests: best.errors.length,
            independentTests: Math.max(1, Math.floor((series.length - MIN_TRAIN) / horizon)),
      };
}

/** Daily history used for forecasting. The first day of data may be partial, so it is dropped. */
export const history = (model: Model, sales: Sale[], get: (s: Sale) => number) =>
      daysBetween(model.firstDay, model.asOf) > 1 ? dailySeries(sales, addDays(model.firstDay, 1), model.asOf, get) : [];
