import { useEffect } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { supabase } from './supabase';

interface Subscription {
  table: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  filter?: string;
}

/**
 * Subscribes to Postgres changes and invalidates the given queries whenever one fires.
 * Pass `enabled: false` to skip (e.g. while an id is still unknown).
 */
export function useRealtimeInvalidate(
  name: string,
  subscriptions: Subscription[],
  queryKeys: QueryKey[],
  enabled = true,
) {
  const queryClient = useQueryClient();
  const subsKey = JSON.stringify(subscriptions);
  const keysKey = JSON.stringify(queryKeys);

  useEffect(() => {
    if (!enabled) return;
    const subs = JSON.parse(subsKey) as Subscription[];
    const keys = JSON.parse(keysKey) as QueryKey[];
    let channel = supabase.channel(`${name}-${crypto.randomUUID()}`);
    for (const s of subs) {
      channel = channel.on(
        'postgres_changes',
        { event: s.event ?? '*', schema: 'public', table: s.table, filter: s.filter },
        () => keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [name, subsKey, keysKey, enabled, queryClient]);
}
