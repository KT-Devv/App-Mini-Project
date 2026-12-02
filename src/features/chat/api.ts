import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { check, supabase, unwrap, unwrapMaybe, type Tables } from '@/lib/supabase';
import { useRealtimeInvalidate } from '@/lib/realtime';
import { uploadFile } from '@/lib/storage';
import { useUser } from '@/features/auth/provider';
import { notify } from '@/features/notifications/api';

export type ChatRoom = Tables<'chat_rooms'>;
export type ChatMessage = Tables<'chat_messages'>;

const keys = {
  myRooms: (uid: string) => ['rooms', 'mine', uid] as const,
  allRooms: ['rooms', 'all'] as const,
  room: (id: string) => ['rooms', 'one', id] as const,
  members: (id: string) => ['rooms', 'members', id] as const,
  messages: (id: string) => ['messages', id] as const,
};

/** Rooms the current user belongs to, most recently created first. */
export function useMyRooms() {
  const user = useUser();
  useRealtimeInvalidate('my-rooms', [{ table: 'chat_room_members', filter: `user_id=eq.${user.id}` }, { table: 'chat_rooms' }], [['rooms']]);
  return useQuery({
    queryKey: keys.myRooms(user.id),
    queryFn: async () => {
      const memberships = unwrap(await supabase.from('chat_room_members').select('room_id').eq('user_id', user.id));
      const ids = memberships.map((m) => m.room_id);
      if (ids.length === 0) return [];
      return unwrap(
        await supabase.from('chat_rooms').select('*').in('id', ids).eq('is_active', true).order('created_at', { ascending: false }),
      );
    },
  });
}

/** Every active room the database lets this user see (used for "Discover"). */
export function useAllRooms() {
  return useQuery({
    queryKey: keys.allRooms,
    queryFn: async () =>
      unwrap(await supabase.from('chat_rooms').select('*').eq('is_active', true).order('created_at', { ascending: false }).limit(50)),
  });
}

export function useRoom(roomId?: string) {
  return useQuery({
    queryKey: keys.room(roomId ?? ''),
    enabled: !!roomId,
    queryFn: async () => unwrapMaybe(await supabase.from('chat_rooms').select('*').eq('id', roomId!).maybeSingle()),
  });
}

export function useRoomMembers(roomId?: string) {
  return useQuery({
    queryKey: keys.members(roomId ?? ''),
    enabled: !!roomId,
    queryFn: async () => unwrap(await supabase.from('chat_room_members').select('*').eq('room_id', roomId!)),
  });
}

export function useCreateRoom() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; description?: string }) => {
      const room = unwrap(
        await supabase
          .from('chat_rooms')
          .insert({ name: input.name, description: input.description || null, created_by: user.id, is_active: true })
          .select()
          .single(),
      );
      // A database trigger normally adds the creator as admin; this covers databases without it.
      const existing = await supabase.from('chat_room_members').select('id').eq('room_id', room.id).eq('user_id', user.id).maybeSingle();
      if (!existing.data) await supabase.from('chat_room_members').insert({ room_id: room.id, user_id: user.id, role: 'admin' });
      return room;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['rooms'] }),
  });
}

export function useJoinRoom() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (roomId: string) => {
      const existing = await supabase.from('chat_room_members').select('id').eq('room_id', roomId).eq('user_id', user.id).maybeSingle();
      if (existing.data) return;
      check(await supabase.from('chat_room_members').insert({ room_id: roomId, user_id: user.id, role: 'member' }));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['rooms'] }),
  });
}

export function useLeaveRoom() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (roomId: string) =>
      check(await supabase.from('chat_room_members').delete().eq('room_id', roomId).eq('user_id', user.id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['rooms'] }),
  });
}

export function useMessages(roomId?: string) {
  useRealtimeInvalidate(
    'room-messages',
    [{ table: 'chat_messages', event: 'INSERT', filter: `room_id=eq.${roomId}` }],
    [keys.messages(roomId ?? '')],
    !!roomId,
  );
  return useQuery({
    queryKey: keys.messages(roomId ?? ''),
    enabled: !!roomId,
    queryFn: async () => {
      const rows = unwrap(
        await supabase
          .from('chat_messages')
          .select('*')
          .eq('room_id', roomId!)
          .order('created_at', { ascending: false })
          .limit(200),
      );
      return rows.reverse();
    },
  });
}

export interface Attachment {
  url: string;
  name: string;
  type: string;
  size: number;
}

export interface SendInput {
  content: string;
  file?: File | null;
  attachment?: Attachment;
  mentionIds?: string[];
  roomName?: string;
}

/** Posts a message to any room (uploading the file first if there is one). */
export async function postMessage(userId: string, roomId: string, input: SendInput) {
  let attachment = input.attachment;
  if (input.file) {
    const { url } = await uploadFile(input.file, 'chat-files');
    attachment = { url, name: input.file.name, type: input.file.type || 'application/octet-stream', size: input.file.size };
  }
  const message = unwrap(
    await supabase
      .from('chat_messages')
      .insert({
        room_id: roomId,
        user_id: userId,
        content: input.content,
        message_type: attachment ? (attachment.type.startsWith('image/') ? 'image' : 'file') : 'text',
        file_url: attachment?.url ?? null,
        file_name: attachment?.name ?? null,
        file_type: attachment?.type ?? null,
        file_size: attachment?.size ?? null,
      })
      .select()
      .single(),
  );
  for (const id of input.mentionIds ?? []) {
    if (id !== userId) void notify(id, `You were mentioned in #${input.roomName ?? 'a room'}`, input.content.slice(0, 140), 'mention', roomId);
  }
  return message;
}

export function useSendMessage(roomId: string) {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SendInput) => postMessage(user.id, roomId, input),
    onSuccess: (message) => {
      queryClient.setQueryData<ChatMessage[]>(keys.messages(roomId), (old) =>
        !old || old.some((m) => m.id === message.id) ? old : [...old, message],
      );
    },
  });
}

/* ---------- Invitations ---------- */

function newInviteCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
}

export function useCreateInviteLink(roomId: string) {
  const user = useUser();
  return useMutation({
    mutationFn: async () => {
      const code = newInviteCode();
      check(
        await supabase.from('chat_room_invitations').insert({
          room_id: roomId,
          invited_by: user.id,
          invitation_code: code,
          status: 'pending',
          expires_at: new Date(Date.now() + 7 * 24 * 3600_000).toISOString(),
        }),
      );
      return `${window.location.origin}/join-room/${code}`;
    },
  });
}

export function useInviteUsers(roomId: string, roomName: string) {
  const user = useUser();
  return useMutation({
    mutationFn: async (input: { userIds?: string[]; email?: string }) => {
      const rows = [
        ...(input.userIds ?? []).map((id) => ({ invited_user: id, email: null as string | null })),
        ...(input.email ? [{ invited_user: null as string | null, email: input.email }] : []),
      ].map((r) => ({
        ...r,
        room_id: roomId,
        invited_by: user.id,
        invitation_code: newInviteCode(),
        status: 'pending',
        expires_at: new Date(Date.now() + 7 * 24 * 3600_000).toISOString(),
      }));
      const inserted = unwrap(await supabase.from('chat_room_invitations').insert(rows).select());
      for (const inv of inserted) {
        if (inv.invited_user) {
          void notify(inv.invited_user, `Invitation to #${roomName}`, `Open ${window.location.origin}/join-room/${inv.invitation_code} to join.`, 'invitation', roomId);
        }
      }
      return inserted.length;
    },
  });
}

export function useInvitation(code?: string) {
  return useQuery({
    queryKey: ['invitation', code],
    enabled: !!code,
    queryFn: async () => {
      // A security-definer function, so people who aren't members yet can open the link.
      const invite = unwrapMaybe(await supabase.rpc('get_invitation_by_code', { code: code! }).maybeSingle());
      if (!invite) return null;
      const [room, inviter] = await Promise.all([
        supabase.from('chat_rooms').select('id, name, description').eq('id', invite.room_id).maybeSingle(),
        supabase.from('profiles').select('username, email').eq('id', invite.invited_by).maybeSingle(),
      ]);
      return { invite, room: room.data, inviter: inviter.data };
    },
  });
}

export function useAcceptInvitation() {
  const join = useJoinRoom();
  return useMutation({
    mutationFn: async (invite: Tables<'chat_room_invitations'>) => {
      await join.mutateAsync(invite.room_id);
      // Mark single-person invites as used; shared links stay reusable until they expire.
      if (invite.invited_user || invite.email) {
        await supabase.from('chat_room_invitations').update({ status: 'accepted' }).eq('id', invite.id);
      }
      return invite.room_id;
    },
  });
}
