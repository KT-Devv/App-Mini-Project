import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, FolderOpen, MoreVertical, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/input';
import { FileDrop, TagInput } from '@/components/shared/FileDrop';
import { formatBytes, timeAgo } from '@/lib/utils';
import { useUser } from '@/features/auth/provider';
import { postMessage, useMyRooms } from '@/features/chat/api';
import { isAssistantReadable } from '@/features/assistant/stream';
import { recordFileShare, useDeletePersonalFile, useMyFiles, useUploadPersonalFile, type PersonalFile } from './api';

function UploadDialog() {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const upload = useUploadPersonalFile();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return void toast.error('Choose a file');
    try {
      await upload.mutateAsync({ file, description, tags });
      toast.success('Saved to My files');
      setFile(null);
      setDescription('');
      setTags([]);
      setOpen(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus /> Upload</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload to My files</DialogTitle>
          <DialogDescription>Keep notes handy and share them into rooms or with the assistant.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <FileDrop file={file} onChange={setFile} />
          <Field label="Description (optional)" htmlFor="f-desc">
            <Textarea id="f-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
          </Field>
          <Field label="Tags" htmlFor="f-tags" hint="Press Enter after each tag.">
            <TagInput value={tags} onChange={setTags} />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={upload.isPending}>{upload.isPending ? 'Uploading…' : 'Upload'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ShareToRoomDialog({ file, onClose }: { file: PersonalFile | null; onClose: () => void }) {
  const user = useUser();
  const { data: rooms = [] } = useMyRooms();
  const queryClient = useQueryClient();
  const share = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const msg = await postMessage(user.id, id, {
        content: `Shared file: ${file!.original_name}`,
        attachment: { url: file!.file_url, name: file!.original_name, type: file!.file_type, size: file!.file_size },
        roomName: name,
      });
      void recordFileShare(file!.id, id, user.id, msg.id);
      return name;
    },
    onSuccess: (name, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['messages', id] });
      toast.success(`Shared to #${name}`);
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share to a room</DialogTitle>
          <DialogDescription>{file?.original_name}</DialogDescription>
        </DialogHeader>
        {rooms.length === 0 ? (
          <EmptyState icon={FolderOpen} title="You're not in any rooms" description="Join or create a room in Chat first." />
        ) : (
          <ul className="grid max-h-72 gap-1 overflow-y-auto">
            {rooms.map((r) => (
              <li key={r.id}>
                <button
                  disabled={share.isPending}
                  onClick={() => share.mutate({ id: r.id, name: r.name })}
                  className="flex w-full items-center justify-between rounded-lg p-3 text-left text-sm hover:bg-accent disabled:opacity-50"
                >
                  #{r.name} <Send className="size-4 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function FilesPage() {
  const { data, isLoading, error, refetch } = useMyFiles();
  const remove = useDeletePersonalFile();
  const navigate = useNavigate();
  const [sharing, setSharing] = useState<PersonalFile | null>(null);
  const total = (data ?? []).reduce((n, f) => n + f.file_size, 0);

  return (
    <>
      <PageHeader
        title="My files"
        description={data ? `${data.length} file${data.length === 1 ? '' : 's'} · ${formatBytes(total)}` : 'Your personal library'}
        actions={<UploadDialog />}
      />
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="grid gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : data!.length === 0 ? (
        <EmptyState icon={FolderOpen} title="No files yet" description="Upload notes, slides or images to keep them in one place." />
      ) : (
        <Card className="divide-y">
          {data!.map((f) => (
            <div key={f.id} className="flex items-center gap-3 p-3">
              {f.file_type.startsWith('image/') ? (
                <img src={f.file_url} alt="" className="size-11 rounded-lg object-cover" loading="lazy" />
              ) : (
                <div className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary"><FileText className="size-5" /></div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.original_name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatBytes(f.file_size)} · {timeAgo(f.created_at)}
                  {f.description ? ` · ${f.description}` : ''}
                </p>
                {f.tags?.length ? (
                  <div className="mt-1 flex flex-wrap gap-1">{f.tags.map((t) => <Badge key={t} variant="outline">#{t}</Badge>)}</div>
                ) : null}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${f.original_name}`}><MoreVertical /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <a href={f.file_url} target="_blank" rel="noreferrer" download={f.original_name}><Download /> Download</a>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSharing(f)}><Send /> Share to a room</DropdownMenuItem>
                  {isAssistantReadable(f.file_type) ? (
                    <DropdownMenuItem onSelect={() => navigate('/assistant', { state: { attach: f } })}>
                      <Sparkles /> Ask the assistant about it
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive"
                    onSelect={() => {
                      if (confirm(`Delete “${f.original_name}”? This can't be undone.`))
                        remove.mutate(f, { onSuccess: () => toast.success('File deleted'), onError: (e) => toast.error(e.message) });
                    }}
                  >
                    <Trash2 /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </Card>
      )}
      <ShareToRoomDialog file={sharing} onClose={() => setSharing(null)} />
    </>
  );
}
