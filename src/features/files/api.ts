import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { check, supabase, unwrap, type Tables } from '@/lib/supabase';
import { removeFileByUrl, uploadFile } from '@/lib/storage';
import { useUser } from '@/features/auth/provider';

export type PersonalFile = Tables<'personal_files'>;

export function useMyFiles() {
  const user = useUser();
  return useQuery({
    queryKey: ['files', user.id],
    queryFn: async () =>
      unwrap(await supabase.from('personal_files').select('*').eq('user_id', user.id).order('created_at', { ascending: false })),
  });
}

export function useUploadPersonalFile() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { file: File; description?: string; tags?: string[] }) => {
      const { url, path } = await uploadFile(input.file, `personal-files/${user.id}`);
      return unwrap(
        await supabase
          .from('personal_files')
          .insert({
            user_id: user.id,
            file_url: url,
            file_name: path.split('/').pop()!,
            original_name: input.file.name,
            file_type: input.file.type || 'application/octet-stream',
            file_size: input.file.size,
            description: input.description || null,
            tags: input.tags?.length ? input.tags : null,
          })
          .select()
          .single(),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['files', user.id] });
      queryClient.invalidateQueries({ queryKey: ['stats', user.id] });
    },
  });
}

export function useDeletePersonalFile() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: PersonalFile) => {
      check(await supabase.from('personal_files').delete().eq('id', file.id).eq('user_id', user.id));
      await removeFileByUrl(file.file_url).catch(() => undefined);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['files', user.id] }),
  });
}

/** Records that a personal file was shared into a room (for the sharing history). */
export async function recordFileShare(fileId: string, roomId: string, sharedBy: string, messageId?: string) {
  await supabase.from('file_shares').insert({ file_id: fileId, chat_room_id: roomId, shared_by: sharedBy, message_id: messageId ?? null });
}
