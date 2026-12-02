import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, unwrap, unwrapMaybe, type Profile } from '@/lib/supabase';
import { useUser } from '@/features/auth/provider';

export type PublicProfile = Pick<Profile, 'id' | 'username' | 'email' | 'avatar_url'>;

export function useMyProfile() {
  const user = useUser();
  return useQuery({
    queryKey: ['profile', user.id],
    queryFn: async () =>
      unwrapMaybe(await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()),
  });
}

/** Looks up several users at once; results are keyed by id for easy rendering. */
export function useProfiles(ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter((id): id is string => !!id))].sort();
  return useQuery({
    queryKey: ['profiles', unique],
    enabled: unique.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const rows = unwrap(
        await supabase.from('profiles').select('id, username, email, avatar_url').in('id', unique),
      );
      return new Map(rows.map((p) => [p.id, p as PublicProfile]));
    },
    placeholderData: (prev) => prev,
  });
}

export function useUpdateProfile() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Pick<Profile, 'username' | 'avatar_url'>>) =>
      unwrap(await supabase.from('profiles').update(patch).eq('id', user.id).select().single()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', user.id] });
      queryClient.invalidateQueries({ queryKey: ['profiles'] });
    },
  });
}

export function useMyStats() {
  const user = useUser();
  return useQuery({
    queryKey: ['stats', user.id],
    queryFn: async () => {
      const count = async (p: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
        const { count, error } = await p;
        if (error) throw new Error(error.message);
        return count ?? 0;
      };
      const [sessions, messages, resources, files] = await Promise.all([
        count(supabase.from('session_participants').select('*', { count: 'exact', head: true }).eq('user_id', user.id)),
        count(supabase.from('chat_messages').select('*', { count: 'exact', head: true }).eq('user_id', user.id)),
        count(supabase.from('resources').select('*', { count: 'exact', head: true }).eq('uploaded_by', user.id)),
        count(supabase.from('personal_files').select('*', { count: 'exact', head: true }).eq('user_id', user.id)),
      ]);
      return { sessions, messages, resources, files };
    },
  });
}
