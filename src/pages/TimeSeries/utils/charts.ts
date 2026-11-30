import type { EChartsOption } from 'echarts';
import { CHART_AXIS } from '@/lib/constants/colors';
import { METRICS, formatDay, periodLabel, type Grain, type MetricKey, type MetricKind, type SeriesPoint, type WeekdayRow } from './series';
import { compact, formatChange, formatValue } from './format';
import { TIERS } from './day';
import type { DayFeatures } from './drivers';

// Checked with the dataviz palette validator against the dark card surface.
export const SERIES_COLORS = { value: '#b98d05', average: '#8b6cf0', up: '#0d9488', down: '#e5484d' };

const tooltip = {
      trigger: 'axis' as const,
      confine: true,
      backgroundColor: CHART_AXIS.tooltip.bg,
      borderColor: CHART_AXIS.tooltip.border,
      textStyle: { color: CHART_AXIS.tooltip.text, fontSize: 12 },
};
const axisLabel = { color: CHART_AXIS.label, fontSize: 11 };
const splitLine = { lineStyle: { color: CHART_AXIS.grid } };
const axisLine = { lineStyle: { color: CHART_AXIS.line } };

/** Two stacked panels (value, then change) sharing one x-axis, crosshair and zoom. */
export function buildTrendOption(
      points: SeriesPoint[],
      options: { metric: MetricKey; grain: Grain; maWindow: number; showAnomalies: boolean },
): EChartsOption {
      const { metric, grain, maWindow, showAnomalies } = options;
      const { label, kind } = METRICS[metric];
      const labels = points.map((p) => periodLabel(p.bucket, grain));
      const maName = `${maWindow}-${grain} average`;
      const changeName = `Change vs previous ${grain}`;

      // Percent changes can be extreme after a very quiet day; clip the axis, not the tooltip.
      const sizes = points.flatMap((p) => (p.change === null ? [] : [Math.abs(p.change)])).sort((a, b) => a - b);
      const p95 = sizes.length ? sizes[Math.floor((sizes.length - 1) * 0.95)] : 0;
      const limit = kind === 'percent' || !p95 ? null : Math.ceil((p95 * 1.2) / 50) * 50;

      return {
            backgroundColor: 'transparent',
            animation: false,
            legend: { top: 0, left: 8, textStyle: axisLabel, data: maWindow > 1 ? [label, maName] : [label] },
            tooltip: {
                  ...tooltip,
                  formatter: (params: any) => {
                        const point = points[(Array.isArray(params) ? params[0] : params).dataIndex];
                        const lines = [
                              `<b>${periodLabel(point.bucket, grain)}</b>${point.bucket.partial ? ' (incomplete period)' : ''}`,
                              `${label}: ${formatValue(point.value, kind)}`,
                              `${changeName}: ${formatChange(point.change, kind)}`,
                        ];
                        if (maWindow > 1) lines.push(`${maName}: ${formatValue(point.movingAvg, kind)}`);
                        if (showAnomalies && point.isAnomaly) {
                              lines.push(`Unusual: ${point.zScore! > 0 ? 'high' : 'low'} (${point.zScore!.toFixed(1)}σ)`);
                        }
                        return lines.join('<br/>');
                  },
            },
            axisPointer: { link: [{ xAxisIndex: 'all' }] },
            grid: [
                  { left: 60, right: 16, top: 40, height: 250 },
                  { left: 60, right: 16, top: 320, height: 100 },
            ],
            xAxis: [0, 1].map((gridIndex) => ({
                  type: 'category' as const,
                  gridIndex,
                  data: labels,
                  axisLine,
                  axisTick: { show: false },
                  axisLabel: { ...axisLabel, show: gridIndex === 1 },
            })),
            yAxis: [
                  { type: 'value', gridIndex: 0, scale: kind === 'percent', splitLine, axisLabel: { ...axisLabel, formatter: (v: number) => compact(v, kind) } },
                  {
                        type: 'value', gridIndex: 1, splitNumber: 2, splitLine,
                        ...(limit ? { min: -limit, max: limit, interval: limit } : {}),
                        axisLabel: { ...axisLabel, formatter: kind === 'percent' ? '{value} pts' : '{value}%' },
                  },
            ],
            dataZoom: [
                  { type: 'inside', xAxisIndex: [0, 1], zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false },
                  { type: 'slider', xAxisIndex: [0, 1], bottom: 6, height: 22, borderColor: CHART_AXIS.line, textStyle: axisLabel },
            ],
            series: [
                  {
                        name: label,
                        type: 'line',
                        data: points.map((p) => p.value),
                        symbol: 'circle',
                        symbolSize: points.length > 60 ? 4 : 8,
                        lineStyle: { color: SERIES_COLORS.value, width: 2 },
                        itemStyle: { color: SERIES_COLORS.value },
                        markPoint: {
                              symbol: 'emptyCircle',
                              symbolSize: 13,
                              label: { show: false },
                              data: !showAnomalies ? [] : points.flatMap((p, i) => (p.isAnomaly
                                    ? [{ coord: [i, p.value!], itemStyle: { color: p.zScore! > 0 ? SERIES_COLORS.up : SERIES_COLORS.down } }]
                                    : [])),
                        },
                  },
                  ...(maWindow > 1 ? [{
                        name: maName,
                        type: 'line' as const,
                        data: points.map((p) => p.movingAvg),
                        symbol: 'none',
                        lineStyle: { color: SERIES_COLORS.average, width: 2, type: 'dashed' as const },
                        itemStyle: { color: SERIES_COLORS.average },
                  }] : []),
                  {
                        name: changeName,
                        type: 'bar',
                        xAxisIndex: 1,
                        yAxisIndex: 1,
                        barMaxWidth: 18,
                        clip: true,
                        data: points.map((p) => ({
                              value: p.change,
                              itemStyle: { color: (p.change ?? 0) >= 0 ? SERIES_COLORS.up : SERIES_COLORS.down },
                        })),
                  },
            ] as EChartsOption['series'],
      };
}

function buildBarOption(labels: string[], values: (number | null)[], kind: MetricKind, tips: string[]): EChartsOption {
      return {
            backgroundColor: 'transparent',
            tooltip: { ...tooltip, axisPointer: { type: 'shadow' }, formatter: (params: any) => tips[(Array.isArray(params) ? params[0] : params).dataIndex] },
            grid: { left: 56, right: 8, top: 12, bottom: 28 },
            xAxis: { type: 'category', data: labels, axisLine, axisTick: { show: false }, axisLabel },
            yAxis: { type: 'value', splitLine, axisLabel: { ...axisLabel, formatter: (v: number) => compact(v, kind) } },
            series: [{ type: 'bar', data: values, barMaxWidth: 28, itemStyle: { color: SERIES_COLORS.value, borderRadius: [4, 4, 0, 0] } }],
      };
}

export function buildWeekdayOption(rows: WeekdayRow[], metric: MetricKey) {
      const { kind, label } = METRICS[metric];
      return buildBarOption(
            rows.map((r) => r.label),
            rows.map((r) => r.average),
            kind,
            rows.map((r) => `<b>${r.label}</b><br/>${metric === 'margin' ? label : `Average ${label.toLowerCase()}`}: ${formatValue(r.average, kind)}<br/>${r.days} trading days`),
      );
}

export function buildHourlyOption(rows: { label: string; revenue: number; sales_count: number }[]) {
      return buildBarOption(
            rows.map((r) => r.label),
            rows.map((r) => Number(r.revenue)),
            'money',
            rows.map((r) => `<b>${r.label}</b><br/>Revenue: ${formatValue(Number(r.revenue), 'money')}<br/>${r.sales_count} sales`),
      );
}

/** Horizontal ranking, largest at the top. */
export function buildRankOption(names: string[], values: number[], kind: MetricKind): EChartsOption {
      return {
            backgroundColor: 'transparent',
            tooltip: { ...tooltip, axisPointer: { type: 'shadow' }, formatter: (params: any) => {
                  const i = (Array.isArray(params) ? params[0] : params).dataIndex;
                  return `<b>${escapeHtml(names[i])}</b><br/>${formatValue(values[i], kind)}`;
            } },
            grid: { left: 8, right: 24, top: 8, bottom: 8, containLabel: true },
            xAxis: { type: 'value', splitLine, axisLabel: { ...axisLabel, formatter: (v: number) => compact(v, kind) } },
            yAxis: { type: 'category', inverse: true, data: names, axisLine, axisTick: { show: false }, axisLabel: { ...axisLabel, width: 130, overflow: 'truncate' } },
            series: [{ type: 'bar', data: values, barMaxWidth: 18, itemStyle: { color: SERIES_COLORS.value, borderRadius: [0, 4, 4, 0] } }],
      };
}

// Price tiers are ordered, so they use one hue from light (cheapest) to dark.
const TIER_COLORS: Record<string, string> = {
      ENTRY: '#fdf0bf', CORE: '#f7d768', MID: '#e5b823', PREMIUM: '#bd9008', LUXURY: '#8f6b0a', ULTRA: '#66490c', UNTIERED: '#6b7280',
};

export function buildTierOption(rows: DayFeatures[]): EChartsOption {
      const present = TIERS.filter((t) => rows.some((r) => r.tiers[t]));
      return {
            backgroundColor: 'transparent',
            legend: { top: 0, textStyle: axisLabel },
            tooltip: { ...tooltip, axisPointer: { type: 'shadow' }, valueFormatter: (v) => formatValue(Number(v), 'money') },
            grid: { left: 56, right: 8, top: 56, bottom: 28 },
            xAxis: { type: 'category', data: rows.map((r) => formatDay(r.day, { day: 'numeric', month: 'short' })), axisLine, axisTick: { show: false }, axisLabel },
            yAxis: { type: 'value', splitLine, axisLabel: { ...axisLabel, formatter: (v: number) => compact(v, 'money') } },
            series: present.map((tier) => ({
                  name: tier, type: 'bar' as const, stack: 'tiers', barMaxWidth: 24,
                  data: rows.map((r) => r.tiers[tier]?.revenue ?? 0),
                  itemStyle: { color: TIER_COLORS[tier], borderColor: '#18181b', borderWidth: 1 },
            })),
      };
}

export function buildScatterOption(points: { day: string; x: number; y: number }[], xName: string, yName: string, selected: string): EChartsOption {
      const number = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
      const label = { ...axisLabel, formatter: (v: number) => number.format(v) };
      return {
            backgroundColor: 'transparent',
            animation: false,
            tooltip: { ...tooltip, trigger: 'item', formatter: (p: any) => {
                  const point = points[p.dataIndex];
                  return `<b>${formatDay(point.day)}</b><br/>${xName}: ${number.format(point.x)}<br/>${yName}: ${number.format(point.y)}`;
            } },
            grid: { left: 56, right: 16, top: 32, bottom: 44 },
            xAxis: { type: 'value', scale: true, name: xName, nameLocation: 'middle', nameGap: 28, nameTextStyle: axisLabel, splitLine, axisLabel: label },
            yAxis: { type: 'value', scale: true, name: yName, nameTextStyle: { ...axisLabel, align: 'left' }, splitLine, axisLabel: label },
            series: [{
                  type: 'scatter',
                  data: points.map((p) => ({
                        value: [p.x, p.y],
                        symbolSize: p.day === selected ? 16 : 8,
                        itemStyle: p.day === selected ? { color: SERIES_COLORS.value, borderColor: '#fff', borderWidth: 2 } : { color: SERIES_COLORS.average, opacity: 0.65 },
                        z: p.day === selected ? 10 : 2,
                  })),
            }],
      };
}

/** POS names go into HTML tooltips, so they must not be read as markup. */
function escapeHtml(text: string) {
      return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
