import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/services/supabase';
import { buildModel, type Snapshot } from './engine';

/** One read-only call returns everything the engine needs (about 2 MB). */
export function useModel() {
      const query = useQuery({
            queryKey: ['rpc', 'fn_intel_snapshot'],
            queryFn: async () => {
                  const { data, error } = await supabase.rpc('fn_intel_snapshot');
                  if (error) throw new Error(error.message);
                  return data as Snapshot;
            },
            staleTime: 10 * 60 * 1000,
            retry: 1,
      });
      const model = useMemo(() => (query.data ? buildModel(query.data) : null), [query.data]);
      return { model, isLoading: query.isLoading, error: query.error as Error | null, refetch: query.refetch, fetching: query.isFetching };
}
