import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/services/supabase';
import type { Filters, Relationships } from './types';

export function useProductRelationships(filters: Filters) {
      return useQuery({
            queryKey: ['rpc', 'fn_product_relationships', filters],
            queryFn: async () => {
                  const { data, error } = await supabase.rpc('fn_product_relationships', {
                        p_from: filters.from || null,
                        p_to: filters.to || null,
                        p_basis: filters.basis,
                        p_customer_category: filters.category || null,
                        p_max_products: filters.maxProducts ? Number(filters.maxProducts) : null,
                        p_min_count: filters.minCount,
                  });
                  if (error) throw error;
                  return data as Relationships;
            },
            staleTime: 5 * 60 * 1000,
            retry: 1,
            placeholderData: keepPreviousData,
      });
}
