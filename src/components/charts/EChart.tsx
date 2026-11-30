import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { EmptyState } from '@/components/ui/primitives';
import { fmtCurrency } from '@/lib/utils';
import { Card } from '@fluentui/react-components';
import type { EChartsOption } from 'echarts';

interface EChartProps {
      option: EChartsOption;
      height?: string;
      className?: string;
      loading?: boolean;
      /** Called with the x-axis index nearest a click anywhere in a plot area. */
      onPointClick?: (index: number) => void;
}

export default function EChart({
      option,
      height = "320px",
      className = "",
      loading = false,
      onPointClick,
}: EChartProps): JSX.Element {
      const containerRef = useRef<HTMLDivElement | null>(null);
      const chartRef = useRef<echarts.ECharts | null>(null);
      const clickRef = useRef(onPointClick);
      clickRef.current = onPointClick;

      useEffect(() => {
            if (!containerRef.current) return;

            const chart = echarts.init(containerRef.current);
            chartRef.current = chart;

            chart.getZr().on("click", (event) => {
                  if (!clickRef.current) return;
                  const point = [event.offsetX, event.offsetY];
                  const grids = (chart.getOption().grid as unknown[] | undefined)?.length ?? 0;
                  for (let gridIndex = 0; gridIndex < grids; gridIndex++) {
                        if (!chart.containPixel({ gridIndex }, point)) continue;
                        const [index] = chart.convertFromPixel({ gridIndex }, point);
                        clickRef.current(Math.round(index));
                        return;
                  }
            });

            const handleResize = () => chart.resize();
            window.addEventListener("resize", handleResize);

            const resizeObserver = new ResizeObserver(() => chart.resize());
            resizeObserver.observe(containerRef.current);

            return () => {
                  window.removeEventListener("resize", handleResize);
                  resizeObserver.disconnect();
                  chart.dispose();
                  chartRef.current = null;
            };
      }, []);

      useEffect(() => {
            if (!chartRef.current) return;
            if (loading) {
                  chartRef.current.showLoading();
            } else {
                  chartRef.current.hideLoading();
                  chartRef.current.setOption(option, true);
            }
      }, [option, loading]);

      return (
            <div
                  ref={containerRef}
                  className={className}
                  style={{ width: "100%", height }}
            />
      );
}
