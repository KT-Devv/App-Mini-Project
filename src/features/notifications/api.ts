import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { check, supabase, unwrap } from '@/lib/supabase';
import { useRealtimeInvalidate } from '@/lib/realtime';
import { useUser } from '@/features/auth/provider';

export function useNotifications() {
  const user = useUser();
  const key = ['notifications', user.id];
  useRealtimeInvalidate('notifications', [{ table: 'notifications', filter: `user_id=eq.${user.id}` }], [key]);
  return useQuery({
    queryKey: key,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(30),
      ),
  });
}

export function useMarkRead() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id?: string) => {
      let q = supabase.from('notifications').update({ is_read: true }).eq('user_id', user.id).eq('is_read', false);
      if (id) q = q.eq('id', id);
      check(await q);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications', user.id] }),
  });
}

/** Sends a notification to another user. Fails silently if the database policy doesn't allow it. */
export async function notify(userId: string, title: string, message: string, type = 'general', relatedId?: string) {
  await supabase.from('notifications').insert({ user_id: userId, title, message, type, related_id: relatedId ?? null });
}
