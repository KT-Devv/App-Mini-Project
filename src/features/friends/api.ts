import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { check, supabase, unwrap, unwrapMaybe } from '@/lib/supabase';
import { useRealtimeInvalidate } from '@/lib/realtime';
import { useUser } from '@/features/auth/provider';
import { notify } from '@/features/notifications/api';
import type { PublicProfile } from '@/features/profile/api';

export type FriendStatus = 'pending' | 'accepted' | 'blocked';

export interface Friendship {
  id: string;
  status: FriendStatus;
  /** The other person in the relationship. */
  other: PublicProfile;
  /** True when the other person sent the request. */
  incoming: boolean;
  created_at: string;
}

export function useFriendships() {
  const user = useUser();
  const key = ['friends', user.id];
  useRealtimeInvalidate('friends', [{ table: 'friends' }], [key]);
  return useQuery({
    queryKey: key,
    queryFn: async (): Promise<Friendship[]> => {
      const rows = unwrap(
        await supabase.from('friends').select('*').or(`user_id.eq.${user.id},friend_id.eq.${user.id}`).order('created_at', { ascending: false }),
      );
      const otherIds = rows.map((r) => (r.user_id === user.id ? r.friend_id : r.user_id));
      const profiles = otherIds.length
        ? unwrap(await supabase.from('profiles').select('id, username, email, avatar_url').in('id', otherIds))
        : [];
      const byId = new Map(profiles.map((p) => [p.id, p]));
      return rows.map((r) => {
        const otherId = r.user_id === user.id ? r.friend_id : r.user_id;
        return {
          id: r.id,
          status: r.status as FriendStatus,
          incoming: r.friend_id === user.id,
          created_at: r.created_at,
          other: byId.get(otherId) ?? { id: otherId, username: 'Unknown user', email: '', avatar_url: null },
        };
      });
    },
  });
}

export function useAcceptedFriends() {
  const q = useFriendships();
  return { ...q, data: q.data?.filter((f) => f.status === 'accepted') };
}

export function useSendFriendRequest() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (identifier: string) => {
      const term = identifier.trim();
      const column = term.includes('@') ? 'email' : 'username';
      const target = unwrapMaybe(await supabase.from('profiles').select('id, username').eq(column, term).maybeSingle());
      if (!target) throw new Error('No user found with that email or username.');
      if (target.id === user.id) throw new Error("You can't add yourself.");
      const existing = unwrap(
        await supabase
          .from('friends')
          .select('id, status')
          .or(`and(user_id.eq.${user.id},friend_id.eq.${target.id}),and(user_id.eq.${target.id},friend_id.eq.${user.id})`),
      );
      if (existing.length) throw new Error(existing[0].status === 'accepted' ? "You're already friends." : 'A request already exists.');
      check(await supabase.from('friends').insert({ user_id: user.id, friend_id: target.id, status: 'pending' }));
      void notify(target.id, 'New friend request', 'Someone wants to study with you. Open Friends to respond.', 'friend_request');
      return target.username;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['friends'] }),
  });
}

export function useRespondFriend() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'accepted' | 'blocked' }) =>
      check(await supabase.from('friends').update({ status }).eq('id', id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['friends'] }),
  });
}

export function useRemoveFriend() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => check(await supabase.from('friends').delete().eq('id', id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['friends'] }),
  });
}
