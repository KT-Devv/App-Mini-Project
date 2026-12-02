import { useRef, useState } from 'react';
import { UploadCloud, X } from 'lucide-react';
import { toast } from 'sonner';
import { MAX_UPLOAD_BYTES } from '@/lib/storage';
import { cn, formatBytes } from '@/lib/utils';

export function FileDrop({ file, onChange, accept }: { file: File | null; onChange: (f: File | null) => void; accept?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function take(f?: File) {
    if (!f) return;
    if (f.size > MAX_UPLOAD_BYTES) return void toast.error('Files must be 10 MB or smaller.');
    onChange(f);
  }

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-lg border bg-muted/50 p-3 text-sm">
        <UploadCloud className="size-5 text-primary" />
        <span className="min-w-0 flex-1 truncate">{file.name}</span>
        <span className="text-xs text-muted-foreground">{formatBytes(file.size)}</span>
        <button type="button" onClick={() => onChange(null)} aria-label="Remove file" className="rounded p-0.5 hover:bg-accent">
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => ref.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files[0]);
      }}
      className={cn(
        'flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-sm text-muted-foreground transition-colors hover:border-primary/50',
        over && 'border-primary bg-primary/5',
      )}
    >
      <UploadCloud className="size-7 text-primary" />
      <span><span className="font-medium text-foreground">Choose a file</span> or drag it here</span>
      <span className="text-xs">Up to 10 MB</span>
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => take(e.target.files?.[0])} />
    </button>
  );
}

export function TagInput({ value, onChange, placeholder }: { value: string[]; onChange: (t: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim().toLowerCase().replace(/^#/, '');
    if (t && !value.includes(t) && value.length < 8) onChange([...value, t]);
    setDraft('');
  };
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-card px-2 py-1.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
      {value.map((t) => (
        <span key={t} className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs">
          #{t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${t}`}>
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
          } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={add}
        placeholder={value.length ? '' : placeholder}
        className="min-w-24 flex-1 bg-transparent px-1 text-sm outline-none"
      />
    </div>
  );
}
