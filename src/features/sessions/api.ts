import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { check, supabase, unwrap, unwrapMaybe, type Tables } from '@/lib/supabase';
import { useRealtimeInvalidate } from '@/lib/realtime';
import { useUser } from '@/features/auth/provider';

export type StudySession = Tables<'study_sessions'> & {
  participants: { user_id: string; joined_at: string }[];
};

export function sessionHostId(s: Pick<StudySession, 'host_id' | 'created_by'>) {
  return s.host_id ?? s.created_by;
}

/** Scheduled = start time is still in the future; otherwise an active session is live. */
export function sessionStatus(s: Pick<StudySession, 'scheduled_for' | 'is_active'>, now = Date.now()) {
  if (!s.is_active) return 'ended' as const;
  if (s.scheduled_for && new Date(s.scheduled_for).getTime() > now) return 'scheduled' as const;
  return 'live' as const;
}

export function useSessions() {
  useRealtimeInvalidate('sessions', [{ table: 'study_sessions' }, { table: 'session_participants' }], [['sessions']]);
  return useQuery({
    queryKey: ['sessions', 'active'],
    queryFn: async (): Promise<StudySession[]> => {
      const rows = unwrap(
        await supabase
          .from('study_sessions')
          .select('*, participants:session_participants(user_id, joined_at)')
          .eq('is_active', true)
          .order('scheduled_for', { ascending: true, nullsFirst: true })
          .order('created_at', { ascending: false }),
      );
      return rows as unknown as StudySession[];
    },
  });
}

export function useSession(id?: string) {
  return useQuery({
    queryKey: ['sessions', 'one', id],
    enabled: !!id,
    queryFn: async () => unwrapMaybe(await supabase.from('study_sessions').select('*').eq('id', id!).maybeSingle()),
  });
}

export interface NewSession {
  title: string;
  subject: string;
  description?: string;
  max_participants: number;
  scheduled_for?: string | null;
}

export function useCreateSession() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewSession) => {
      const session = unwrap(
        await supabase
          .from('study_sessions')
          .insert({
            title: input.title,
            subject: input.subject,
            description: input.description || null,
            max_participants: input.max_participants,
            scheduled_for: input.scheduled_for || null,
            start_time: input.scheduled_for || new Date().toISOString(),
            created_by: user.id,
            host_id: user.id,
            is_active: true,
          })
          .select()
          .single(),
      );
      await supabase.from('session_participants').insert({ session_id: session.id, user_id: user.id });
      return session;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });
}

export function useJoinSession() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (session: StudySession) => {
      if (session.participants.some((p) => p.user_id === user.id)) return;
      if (session.max_participants && session.participants.length >= session.max_participants) {
        throw new Error('This session is full.');
      }
      check(await supabase.from('session_participants').insert({ session_id: session.id, user_id: user.id }));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useLeaveSession() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sessionId: string) =>
      check(await supabase.from('session_participants').delete().eq('session_id', sessionId).eq('user_id', user.id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });
}

export function useEndSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sessionId: string) =>
      check(await supabase.from('study_sessions').update({ is_active: false, end_time: new Date().toISOString() }).eq('id', sessionId)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });
}
