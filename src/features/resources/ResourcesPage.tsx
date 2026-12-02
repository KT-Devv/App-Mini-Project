import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookOpen, Download, FileText, Image as ImageIcon, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { FileDrop, TagInput } from '@/components/shared/FileDrop';
import { useProfiles } from '@/features/profile/api';
import { cn, displayName, formatBytes, SUBJECTS, timeAgo } from '@/lib/utils';
import { countDownload, hasRealFile, useResources, useUploadResource, type Resource } from './api';

function UploadDialog() {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const upload = useUploadResource();

  function reset() {
    setFile(null);
    setTitle('');
    setSubject('');
    setDescription('');
    setTags([]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return void toast.error('Choose a file to upload');
    if (!subject) return void toast.error('Pick a subject');
    try {
      await upload.mutateAsync({ file, title: title.trim() || file.name.replace(/\.[^.]+$/, ''), subject, description, tags });
      toast.success('Resource shared');
      reset();
      setOpen(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus /> Share resource</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share a resource</DialogTitle>
          <DialogDescription>Notes, past papers, slides, anything that helps others study.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <FileDrop
            file={file}
            onChange={(f) => {
              setFile(f);
              if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ''));
            }}
          />
          <Field label="Title" htmlFor="r-title">
            <Input id="r-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          </Field>
          <Field label="Subject" htmlFor="r-subject">
            <NativeSelect id="r-subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">Select…</option>
              {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Description (optional)" htmlFor="r-desc">
            <Textarea id="r-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
          </Field>
          <Field label="Tags" htmlFor="r-tags" hint="Press Enter after each tag.">
            <TagInput value={tags} onChange={setTags} placeholder="e.g. exam, week-3" />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={upload.isPending}>{upload.isPending ? 'Uploading…' : 'Share'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResourceCard({ r, uploader }: { r: Resource; uploader: string }) {
  const Icon = r.file_type.startsWith('image/') ? ImageIcon : FileText;
  const real = hasRealFile(r);
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-medium leading-snug">{r.title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {uploader} · {timeAgo(r.created_at)} · {formatBytes(r.size)}
          </p>
        </div>
      </div>
      {r.description ? <p className="line-clamp-2 text-sm text-muted-foreground">{r.description}</p> : null}
      <div className="flex flex-wrap gap-1">
        <Badge>{r.subject}</Badge>
        {r.tags.map((t) => <Badge key={t} variant="outline">#{t}</Badge>)}
      </div>
      <div className="mt-auto flex items-center justify-between pt-1">
        <span className="text-xs text-muted-foreground">{r.downloads ?? 0} downloads</span>
        {real ? (
          <Button size="sm" variant="outline" asChild>
            <a href={r.file_url} target="_blank" rel="noreferrer" onClick={() => void countDownload(r)}>
              <Download /> Open
            </a>
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">File unavailable</span>
        )}
      </div>
    </Card>
  );
}

export default function ResourcesPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const subject = params.get('subject') ?? 'All';
  const { data, isLoading, error, refetch } = useResources();
  const { data: profiles } = useProfiles((data ?? []).map((r) => r.uploaded_by));

  const subjects = useMemo(() => ['All', ...new Set((data ?? []).map((r) => r.subject))], [data]);
  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return (data ?? []).filter(
      (r) =>
        (subject === 'All' || r.subject === subject) &&
        (!q || r.title.toLowerCase().includes(q) || r.description?.toLowerCase().includes(q) || r.tags.some((t) => t.includes(q))),
    );
  }, [data, query, subject]);

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v && v !== 'All') next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title="Resources" description="Study materials shared by the community." actions={<UploadDialog />} />
      <div className="mb-4 grid gap-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => set('q', e.target.value)} placeholder="Search titles, descriptions, tags" className="pl-9" />
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {subjects.map((s) => (
            <button
              key={s}
              onClick={() => set('subject', s)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1 text-sm transition-colors',
                s === subject ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent',
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-48" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={BookOpen} title={data?.length ? 'No matches' : 'No resources yet'} description={data?.length ? 'Try a different search or subject.' : 'Be the first to share your notes.'} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r) => <ResourceCard key={r.id} r={r} uploader={displayName(profiles?.get(r.uploaded_by ?? ''))} />)}
        </div>
      )}
    </>
  );
}
