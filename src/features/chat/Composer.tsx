import { useMemo, useRef, useState } from 'react';
import { FolderOpen, Loader2, Mic, Paperclip, Send, Square, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MAX_UPLOAD_BYTES } from '@/lib/storage';
import { cn, displayName, formatBytes } from '@/lib/utils';
import type { PublicProfile } from '@/features/profile/api';
import { FilePickerDialog } from '@/features/files/FilePickerDialog';
import type { PersonalFile } from '@/features/files/api';
import { useVoiceInput } from './useVoiceInput';

export interface ComposerSubmit {
  content: string;
  file: File | null;
  personalFile: PersonalFile | null;
  mentionIds: string[];
}

interface Props {
  placeholder: string;
  members: PublicProfile[];
  disabled?: boolean;
  onSubmit: (value: ComposerSubmit) => Promise<void>;
}

export function Composer({ placeholder, members, disabled, onSubmit }: Props) {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [personalFile, setPersonalFile] = useState<PersonalFile | null>(null);
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const voice = useVoiceInput((t) => setText((prev) => (prev ? `${prev} ${t}` : t)));

  const suggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return members.filter((m) => displayName(m).toLowerCase().includes(q)).slice(0, 6);
  }, [members, mentionQuery]);

  function updateMentionQuery(value: string, caret: number) {
    const match = /(^|\s)@([\w.-]*)$/.exec(value.slice(0, caret));
    setMentionQuery(match ? match[2] : null);
    setHighlight(0);
  }

  function insertMention(p: PublicProfile) {
    const el = inputRef.current;
    const caret = el?.selectionStart ?? text.length;
    const before = text.slice(0, caret).replace(/@([\w.-]*)$/, `@${displayName(p).replace(/\s+/g, '_')} `);
    const next = before + text.slice(caret);
    setText(next);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  }

  function pickFile(f?: File) {
    if (!f) return;
    if (f.size > MAX_UPLOAD_BYTES) {
      toast.error('Files must be 10 MB or smaller.');
      return;
    }
    setPersonalFile(null);
    setFile(f);
  }

  async function submit() {
    const content = text.trim();
    if ((!content && !file && !personalFile) || sending) return;
    const mentioned = new Set((content.match(/@([\w.-]+)/g) ?? []).map((m) => m.slice(1).toLowerCase()));
    const mentionIds = members.filter((m) => mentioned.has(displayName(m).replace(/\s+/g, '_').toLowerCase())).map((m) => m.id);
    setSending(true);
    try {
      await onSubmit({ content, file, personalFile, mentionIds });
      setText('');
      setFile(null);
      setPersonalFile(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      toast.error((e as Error).message || 'Message not sent');
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  const attachment = file ? { name: file.name, size: file.size } : personalFile ? { name: personalFile.original_name, size: personalFile.file_size } : null;

  return (
    <div className="pb-safe relative border-t bg-background px-3 pt-3">
      {suggestions.length > 0 ? (
        <ul role="listbox" className="absolute bottom-full left-3 mb-2 w-64 overflow-hidden rounded-xl border bg-popover p-1 shadow-lg">
          {suggestions.map((m, i) => (
            <li key={m.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMention(m);
                }}
                className={cn('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm', i === highlight && 'bg-accent')}
              >
                <UserAvatar name={displayName(m)} src={m.avatar_url} size="sm" />
                {displayName(m)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {attachment ? (
        <div className="mb-2 flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
          <Paperclip className="size-4 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
          <span className="text-xs text-muted-foreground">{formatBytes(attachment.size)}</span>
          <button
            type="button"
            aria-label="Remove attachment"
            onClick={() => {
              setFile(null);
              setPersonalFile(null);
              if (fileRef.current) fileRef.current.value = '';
            }}
            className="rounded p-0.5 hover:bg-accent"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <div className="flex items-end gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Attach a file" disabled={disabled || sending}>
              <Paperclip />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top">
            <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
              <Upload /> Upload from device
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setPickerOpen(true)}>
              <FolderOpen /> Choose from My files
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <input ref={fileRef} type="file" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />

        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder={placeholder}
          aria-label="Message"
          onChange={(e) => {
            setText(e.target.value);
            updateMentionQuery(e.target.value, e.target.selectionStart);
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
          }}
          onKeyDown={(e) => {
            if (suggestions.length) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setHighlight((h) => (h + (e.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length);
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                insertMention(suggestions[highlight]);
                return;
              }
              if (e.key === 'Escape') return setMentionQuery(null);
            }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          className="max-h-40 min-h-10 flex-1 resize-none rounded-2xl border border-input bg-card px-4 py-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />

        {voice.supported && !text.trim() && !attachment ? (
          <Button
            variant={voice.state === 'recording' ? 'destructive' : 'ghost'}
            size="icon"
            onClick={voice.toggle}
            disabled={disabled || voice.state === 'transcribing'}
            aria-label={voice.state === 'recording' ? 'Stop recording' : 'Record a voice message'}
          >
            {voice.state === 'transcribing' ? <Loader2 className="animate-spin" /> : voice.state === 'recording' ? <Square /> : <Mic />}
          </Button>
        ) : (
          <Button size="icon" className="rounded-full" onClick={() => void submit()} disabled={disabled || sending} aria-label="Send">
            {sending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        )}
      </div>

      <FilePickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(f) => {
          setFile(null);
          setPersonalFile(f);
        }}
      />
    </div>
  );
}
