import { supabase } from './supabase';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const BUCKET = 'uploads';

/** Uploads to the shared `uploads` bucket and returns the public URL and storage path. */
export async function uploadFile(file: File, folder: string) {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Files must be 10 MB or smaller.');
  const ext = file.name.includes('.') ? file.name.split('.').pop() : 'bin';
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, path };
}

/** Best-effort removal of a file previously uploaded with {@link uploadFile}. */
export async function removeFileByUrl(url: string) {
  const marker = `/object/public/${BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return;
  await supabase.storage.from(BUCKET).remove([decodeURIComponent(url.slice(idx + marker.length))]);
}
