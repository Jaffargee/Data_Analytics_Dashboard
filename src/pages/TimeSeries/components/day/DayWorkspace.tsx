import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { TAB_TRIGGER_CLASS } from '@/lib/constants/tabs';
import { Panel } from '../Panel';
import { PaymentFilter } from './PaymentFilter';
import { SalesTab } from './SalesTab';
import { ProductsTab } from './ProductsTab';
import { CustomersTab } from './CustomersTab';
import { DriversTab } from './DriversTab';
import { TiersTab } from './TiersTab';
import { CorrelationTab } from './CorrelationTab';
import { useDayBaseline, useDayTransactions, useDriverFeatures } from '../../hooks';
import { filterByMethod, methodLabel } from '../../utils/day';
import { formatDay } from '../../utils/series';

export const DAY_TABS = [
      ['sales', 'Sales'], ['products', 'Products'], ['customers', 'Customers'],
      ['drivers', 'Sales drivers'], ['tiers', 'Price tiers'], ['correlations', 'Correlations'],
] as const;

const todayInLagos = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());

const FILTERED = new Set(['sales', 'products', 'customers']);

export const DayTabTriggers = () => <>{DAY_TABS.map(([value, label]) => <Tabs.Trigger key={value} value={value} className={TAB_TRIGGER_CLASS}>{label}</Tabs.Trigger>)}</>;

function Status({ error, what }: { error: unknown; what: string }) {
      const e = error as { message?: string; code?: string } | null;
      return (
            <Panel title={what}>
                  <p role={e ? 'alert' : 'status'} className={e ? 'text-sm text-accent-red' : 'text-sm text-ink-muted'}>
                        {e ? `Could not load: ${e.message}` : 'Loading…'}
                        {e?.code === '42501' && ' This data is not open to anonymous visitors; it needs an authorised Supabase session.'}
                  </p>
            </Panel>
      );
}

/** Panels for the day tabs. Must be rendered inside Tabs.Root. */
export function DayTabPanels({ day, tab }: { day: string; tab: string }) {
      const [method, setMethod] = useState<string | null>(null);
      const tx = useDayTransactions(day);
      const features = useDriverFeatures();
      const baseline = useDayBaseline(day);
      const sales = tx.data;
      const filtered = sales ? filterByMethod(sales, method) : [];

      const needsSales = FILTERED.has(tab) || tab === 'drivers';
      const needsFeatures = !FILTERED.has(tab);
      const error = (needsSales && tx.error) || (needsFeatures && features.error) || (tab === 'drivers' && baseline.error) || null;
      const loading = (needsSales && !sales) || (needsFeatures && !features.data) || (tab === 'drivers' && !baseline.data);

      if (tab === 'trend') return null;

      return (
            <div className="space-y-3">
                  <p className="text-xs text-ink-muted">
                        Showing {formatDay(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. Pick another day in the calendar.
                        {!FILTERED.has(tab) && method !== null && ` The ${methodLabel(method)} filter does not apply to this tab.`}
                  </p>
                  {day === todayInLagos() && (
                        <p role="note" className="rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-3 text-xs text-accent-gold">
                              This is today. More sales may still be synced, so totals and comparisons with earlier days are not final.
                        </p>
                  )}
                  {error || loading ? <Status error={error} what={DAY_TABS.find(([v]) => v === tab)![1]} /> : (
                        <>
                              {FILTERED.has(tab) && <PaymentFilter sales={sales!} value={method} onChange={setMethod} />}
                              {FILTERED.has(tab) && method !== null && tab !== 'sales' && (
                                    <p className="text-xs text-ink-muted">Based on whole sales that include a {methodLabel(method)} payment. Split sales include every item.</p>
                              )}
                              <Tabs.Content value="sales"><SalesTab key={day} sales={filtered} method={method} day={day} /></Tabs.Content>
                              <Tabs.Content value="products"><ProductsTab sales={filtered} day={day} /></Tabs.Content>
                              <Tabs.Content value="customers"><CustomersTab sales={filtered} day={day} /></Tabs.Content>
                              <Tabs.Content value="drivers">{sales && features.data && baseline.data && <DriversTab day={day} sales={sales} features={features.data} baseline={baseline.data} />}</Tabs.Content>
                              <Tabs.Content value="tiers">{features.data && <TiersTab day={day} features={features.data} />}</Tabs.Content>
                              <Tabs.Content value="correlations">{features.data && <CorrelationTab day={day} features={features.data} />}</Tabs.Content>
                        </>
                  )}
            </div>
      );
}
