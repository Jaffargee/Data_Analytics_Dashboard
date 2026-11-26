import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/services/supabase';
import { classify } from './cap';
import type { RawReport } from './types';

export function useCapitalReport(from: string, to: string) {
      const query = useQuery({
            queryKey: ['rpc', 'fn_inventory_capital_report', from, to],
            queryFn: async () => {
                  const { data, error } = await supabase.rpc('fn_inventory_capital_report', {
                        p_from: from || null,
                        p_to: to || null,
                  });
                  if (error) throw error;
                  return data as RawReport;
            },
            staleTime: 5 * 60 * 1000,
            retry: 1,
            placeholderData: keepPreviousData,
      });
      const products = useMemo(() => (query.data ? classify(query.data.products, query.data.meta) : []), [query.data]);
      return { ...query, report: query.data, products };
}
