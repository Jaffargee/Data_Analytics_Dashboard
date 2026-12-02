import type { EChartsOption } from 'echarts';
import { CHART_AXIS } from '@/lib/constants/colors';
import { compact, formatValue } from '@/pages/TimeSeries/utils/format';
import type { ChartSpec } from './engine/types';

const COLORS = ['#b98d05', '#8b6cf0', '#0d9488', '#e5484d'];

export function buildOption(spec: ChartSpec): EChartsOption {
      const horizontal = spec.type === 'hbar';
      const value = { type: 'value' as const, axisLabel: { color: CHART_AXIS.label, fontSize: 11, formatter: (v: number) => compact(v, spec.kind) }, splitLine: { lineStyle: { color: CHART_AXIS.grid } } };
      const category = {
            type: 'category' as const, data: spec.labels, inverse: horizontal,
            axisLabel: { color: CHART_AXIS.label, fontSize: 11, hideOverlap: !horizontal, width: horizontal ? 150 : undefined, overflow: 'truncate' as const },
            axisLine: { lineStyle: { color: CHART_AXIS.line } },
      };
      return {
            backgroundColor: 'transparent',
            animation: false,
            legend: spec.series.length > 1 ? { top: 0, textStyle: { color: CHART_AXIS.label, fontSize: 11 } } : undefined,
            grid: { left: horizontal ? 160 : 56, right: 16, top: spec.series.length > 1 ? 32 : 12, bottom: horizontal ? 8 : 28, containLabel: false },
            tooltip: {
                  trigger: 'axis', axisPointer: { type: horizontal ? 'shadow' : 'line' }, confine: true,
                  backgroundColor: CHART_AXIS.tooltip.bg, borderColor: CHART_AXIS.tooltip.border, textStyle: { color: CHART_AXIS.tooltip.text, fontSize: 12 },
                  valueFormatter: (v: unknown) => (typeof v === 'number' ? formatValue(v, spec.kind) : '—'),
            },
            xAxis: horizontal ? value : category,
            yAxis: horizontal ? category : value,
            series: spec.series.map((s, i) => ({
                  name: s.name,
                  type: spec.type === 'line' ? 'line' : 'bar',
                  data: s.data,
                  color: COLORS[i % COLORS.length],
                  ...(spec.type === 'line' ? { showSymbol: false, smooth: false, lineStyle: { width: 2, type: s.dashed ? 'dashed' : 'solid' }, connectNulls: false } : { barMaxWidth: 28, itemStyle: { borderRadius: horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0] } }),
            })) as EChartsOption['series'],
      };
}
