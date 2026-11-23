import React, { useMemo } from 'react';
import CalenderCard from './components/CalCard';
import { Stats, TopBar } from '@/components/ui';
import { StatCardProps } from '@/components/ui/controls/primitives/types';
import { fmt, fmtCurrency } from '@/lib/utils';
import { TrendingUp } from 'lucide-react';
import { useDailyRevenuePctChange } from '@/hooks/data';
import EChart from '@/components/charts/EChart';
import { buildRevenuePctChange } from '@/components/charts/charts';
import { EChartsOption } from 'echarts';
import { analyzePctChanges } from './utils/metric';


export default function TimeSeries() {

      const dailyStats: StatCardProps[] = [
            {
                  label: "Revenue",
                  value: fmtCurrency(6_380_500),
                  sub: "Actual Revenue",
                  accent: 'teal',
                  icon: <TrendingUp size={18} />,
                  trend: 5
            },
            {
                  label: "Profit",
                  value: fmtCurrency(680_000),
                  sub: "Gross Profit",
                  accent: 'gold',
                  icon: <TrendingUp size={18} />,
                  trend: 3
            },
            {
                  label: "COGS",
                  value: fmtCurrency(6_380_500),
                  sub: "Actual Cost of Goods",
                  accent: 'purple',
                  icon: <TrendingUp size={18} />,
                  trend: -8.78
            },
            {
                  label: "Total Transaction",
                  value: fmt(43),
                  sub: "Total Number of sales",
                  accent: 'red',
                  icon: <TrendingUp size={18} />,
                  trend: 6
            },
            {
                  label: "Total Items Sold",
                  value: fmt(314),
                  sub: "Total Number of items sold",
                  accent: 'goal',
                  icon: <TrendingUp size={18} />,
                  trend: 12
            },
      ]

      const { data, isLoading, isError, error } = useDailyRevenuePctChange();
      
      const items = data?.data ?? [];
      const option = buildRevenuePctChange(items)
      const stats = useMemo(() => analyzePctChanges(items), [items]);

      if (isLoading) {
            return <h1>Loading....</h1>
      }
      

      return (
            <div className='w-full relative h-full min-h-screen'>
                  <TopBar title='Time Series Analysis' />
                  <div className="grid grid-cols-1 gap-2 p-6 xl:grid-cols-12 items-start w-full">
                        <CalenderCard />
                        <div className="xl:col-span-8 h-full rounded-lg">
                              <Stats
                                    stats={dailyStats}
                              />
                        </div>
                        <div className='xl:col-span-12'>
                              <div className="w-full h-full relative">
                                    <EChart
                                          option={option as EChartsOption}
                                          loading={isLoading}
                                    />
                              </div>
                        </div>
                        <div className='xl:col-span-12'>
                              <p>Overall Mean Growth: {stats?.mean}%</p>
                              <p>
                              Best Day: {stats?.max?.pct_change}% ({stats?.max?.sale_date})
                              </p>
                              <p>
                              Worst Day: {stats?.min?.pct_change}% ({stats?.min?.sale_date})
                              </p>

                              {/* Upper vs. Lower Cluster Breakdown */}
                              <p>
                              Above Average: {stats?.aboveAvgCount} days (Cluster Avg: +{stats?.upperClusterMean}%)
                              </p>
                              <p>
                              Below Average: {stats?.belowAvgCount} days (Cluster Avg: {stats?.lowerClusterMean}%)
                              </p>
                              <p>
                              Positive DOD Change: {stats?.posChangeCount} days
                              </p>
                              <p>
                              Negative DOD Change: {stats?.negChangeCount} days
                              </p>
                        </div>
                  </div>
            </div>
      )
}