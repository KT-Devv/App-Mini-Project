import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, unwrap, type Tables } from '@/lib/supabase';
import { useRealtimeInvalidate } from '@/lib/realtime';
import { uploadFile } from '@/lib/storage';
import { useUser } from '@/features/auth/provider';

export type Resource = Tables<'resources'> & { tags: string[] };

export function useResources() {
  useRealtimeInvalidate('resources', [{ table: 'resources' }], [['resources']]);
  return useQuery({
    queryKey: ['resources'],
    queryFn: async (): Promise<Resource[]> => {
      const rows = unwrap(await supabase.from('resources').select('*').order('created_at', { ascending: false }).limit(200));
      const ids = rows.map((r) => r.id);
      const tags = ids.length ? (await supabase.from('resource_tags').select('*').in('resource_id', ids)).data ?? [] : [];
      return rows.map((r) => ({ ...r, tags: tags.filter((t) => t.resource_id === r.id).map((t) => t.tag) }));
    },
  });
}

export function useUploadResource() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { file: File; title: string; subject: string; description?: string; tags: string[] }) => {
      const { url } = await uploadFile(input.file, 'resources');
      const resource = unwrap(
        await supabase
          .from('resources')
          .insert({
            title: input.title,
            subject: input.subject,
            description: input.description || null,
            file_url: url,
            file_type: input.file.type || 'application/octet-stream',
            size: input.file.size,
            uploaded_by: user.id,
            downloads: 0,
          })
          .select()
          .single(),
      );
      if (input.tags.length) {
        await supabase.from('resource_tags').insert(input.tags.map((tag) => ({ resource_id: resource.id, tag })));
      }
      return resource;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['stats', user.id] });
    },
  });
}

/** Counts a download. Uses the atomic RPC when the v2 migration is applied, else a plain update. */
export async function countDownload(resource: Resource) {
  const { error } = await supabase.rpc('increment_resource_downloads', { resource_uuid: resource.id });
  if (error) {
    await supabase.from('resources').update({ downloads: (resource.downloads ?? 0) + 1 }).eq('id', resource.id);
  }
}

/** Resources uploaded before v2 only stored a placeholder path, not a real file. */
export function hasRealFile(r: Pick<Resource, 'file_url'>) {
  return /^https?:\/\//.test(r.file_url);
}
