import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, FileText, FolderOpen, History, Loader2, Paperclip, Plus, Send, Sparkles, Square, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/avatar';
import { NativeSelect } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { uploadFile } from '@/lib/storage';
import { cn, displayName, SUBJECTS, timeAgo } from '@/lib/utils';
import { useUser } from '@/features/auth/provider';
import { useMyProfile } from '@/features/profile/api';
import { FilePickerDialog } from '@/features/files/FilePickerDialog';
import type { PersonalFile } from '@/features/files/api';
import { isAssistantReadable, streamReply, type AssistantAttachment, type AssistantMessage } from './stream';
import { useConversations, type Conversation } from './store';

const SUGGESTIONS = [
  'Explain the chain rule with a worked example',
  'Quiz me on cell biology, one question at a time',
  "What's the difference between a list and a tuple in Python?",
  'Help me plan a revision timetable for 3 exams in 2 weeks',
];

const uid = () => crypto.randomUUID();

function Bubble({ m, streaming, userName, avatar }: { m: AssistantMessage; streaming: boolean; userName: string; avatar?: string | null }) {
  const mine = m.role === 'user';
  return (
    <div className={cn('flex gap-3', mine && 'flex-row-reverse')}>
      {mine ? (
        <UserAvatar name={userName} src={avatar} size="sm" />
      ) : (
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-violet-600 text-white">
          <Sparkles className="size-4" />
        </div>
      )}
      <div className={cn('group flex min-w-0 max-w-[85%] flex-col gap-1.5', mine && 'items-end')}>
        {m.attachments?.length ? (
          <div className="flex flex-wrap gap-1.5">
            {m.attachments.map((a) => (
              <span key={a.url} className="flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs">
                <FileText className="size-3" /> {a.name}
              </span>
            ))}
          </div>
        ) : null}
        <div
          className={cn(
            'rounded-2xl px-4 py-2.5 text-sm',
            mine ? 'rounded-tr-md bg-primary text-primary-foreground' : 'rounded-tl-md border bg-card',
            m.error && 'border-destructive/40 bg-destructive/5 text-destructive',
          )}
        >
          {mine ? (
            <p className="whitespace-pre-wrap break-words">{m.content}</p>
          ) : m.content ? (
            <div className="prose prose-sm max-w-none break-words dark:prose-invert prose-pre:bg-muted prose-pre:text-foreground prose-code:before:content-none prose-code:after:content-none">
              <Markdown remarkPlugins={[remarkGfm]}>{m.content}</Markdown>
            </div>
          ) : streaming ? (
            <span className="flex items-center gap-1 py-1" aria-label="Thinking">
              {[0, 150, 300].map((d) => (
                <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d}ms` }} />
              ))}
            </span>
          ) : null}
        </div>
        {!mine && m.content && !streaming ? (
          <button
            onClick={() => navigator.clipboard.writeText(m.content).then(() => toast.success('Copied'))}
            className="flex items-center gap-1 text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
          >
            <Copy className="size-3" /> Copy
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function AssistantPage() {
  const user = useUser();
  const { data: profile } = useMyProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const [conversations, setConversations] = useConversations(user.id);
  const [activeId, setActiveId] = useState<string | null>(() => conversations[0]?.id ?? null);
  const [subject, setSubject] = useState('');
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AssistantAttachment[]>([]);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const active = useMemo(() => conversations.find((c) => c.id === activeId) ?? null, [conversations, activeId]);
  const messages = useMemo(() => active?.messages ?? [], [active]);
  const userName = displayName(profile ?? { email: user.email });

  // Arriving from My files with "Ask the assistant about it".
  useEffect(() => {
    const f = (location.state as { attach?: PersonalFile } | null)?.attach;
    if (f) {
      setActiveId(null);
      setAttachments([{ url: f.file_url, type: f.file_type, name: f.original_name }]);
      setInput(`Summarise the key points of “${f.original_name}”.`);
      navigate('.', { replace: true, state: null });
    }
  }, [location.state, navigate]);

  useEffect(() => {
    if (active) setSubject(active.subject ?? '');
  }, [active]);

  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function patchConversation(id: string, fn: (c: Conversation) => Conversation) {
    setConversations((all) => all.map((c) => (c.id === id ? fn(c) : c)));
  }

  async function send(text = input) {
    const content = text.trim();
    if (!content || streamingId) return;
    const userMsg: AssistantMessage = { id: uid(), role: 'user', content, attachments: attachments.length ? attachments : undefined };
    const reply: AssistantMessage = { id: uid(), role: 'assistant', content: '' };

    let convId = active?.id;
    if (!convId) {
      convId = uid();
      const conv: Conversation = { id: convId, title: content.slice(0, 60), subject: subject || undefined, updatedAt: Date.now(), messages: [] };
      setConversations((all) => [conv, ...all]);
      setActiveId(convId);
    }
    const history = [...messages, userMsg];
    const id = convId;
    patchConversation(id, (c) => ({ ...c, subject: subject || undefined, updatedAt: Date.now(), messages: [...history, reply] }));
    setInput('');
    setAttachments([]);
    if (inputRef.current) inputRef.current.style.height = 'auto';
    setStreamingId(reply.id);

    const controller = new AbortController();
    abortRef.current = controller;
    const update = (fn: (m: AssistantMessage) => AssistantMessage) =>
      patchConversation(id, (c) => ({ ...c, messages: c.messages.map((m) => (m.id === reply.id ? fn(m) : m)) }));

    try {
      await streamReply(history, {
        subject: subject || undefined,
        signal: controller.signal,
        onText: (chunk) => update((m) => ({ ...m, content: m.content + chunk })),
      });
    } catch (e) {
      if (!controller.signal.aborted) {
        update((m) => ({ ...m, error: !m.content, content: m.content || (e as Error).message }));
        if (!(e as Error).message.includes('HTTP')) toast.error((e as Error).message);
      }
    } finally {
      setStreamingId(null);
      abortRef.current = null;
    }
  }

  async function uploadAttachment(file?: File) {
    if (!file) return;
    if (!isAssistantReadable(file.type)) return void toast.error('The assistant can read images, PDFs and text files.');
    setUploading(true);
    try {
      const { url } = await uploadFile(file, `assistant/${user.id}`);
      setAttachments((a) => [...a, { url, type: file.type, name: file.name }].slice(0, 3));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="flex h-[calc(100dvh-3.5rem-4.25rem)] min-h-0 flex-col lg:h-[calc(100dvh-3.5rem)]">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Sparkles className="size-5 shrink-0 text-primary" />
          <h1 className="truncate font-semibold">{active?.title ?? 'Study assistant'}</h1>
        </div>
        <NativeSelect value={subject} onChange={(e) => setSubject(e.target.value)} className="h-9 w-36" aria-label="Subject">
          <option value="">Any subject</option>
          {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
        </NativeSelect>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Chat history"><History /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel>Recent chats (saved on this device)</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {conversations.length === 0 ? (
              <p className="px-2 py-4 text-center text-sm text-muted-foreground">No chats yet</p>
            ) : (
              <div className="max-h-80 overflow-y-auto">
                {[...conversations].sort((a, b) => b.updatedAt - a.updatedAt).map((c) => (
                  <DropdownMenuItem key={c.id} onSelect={() => setActiveId(c.id)} className={cn(c.id === activeId && 'bg-accent')}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{c.title}</span>
                      <span className="text-xs text-muted-foreground">{timeAgo(c.updatedAt)}</span>
                    </span>
                    <button
                      aria-label="Delete chat"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConversations((all) => all.filter((x) => x.id !== c.id));
                        if (c.id === activeId) setActiveId(null);
                      }}
                      className="rounded p-1 hover:bg-destructive/10"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </DropdownMenuItem>
                ))}
              </div>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="ghost" size="icon" aria-label="New chat" onClick={() => setActiveId(null)} disabled={!!streamingId}>
          <Plus />
        </Button>
      </div>

      <div ref={scroller} className="flex-1 overflow-y-auto px-3 py-4" aria-live="polite">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-lg flex-col items-center gap-5 pt-8 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-violet-600 text-white shadow-lg">
              <Sparkles className="size-7" />
            </div>
            <div>
              <h2 className="text-xl font-semibold">What are you studying?</h2>
              <p className="mt-1 text-sm text-muted-foreground">Ask for an explanation, a worked example or a quiz. Attach notes, slides or a photo of a problem.</p>
            </div>
            <div className="grid w-full gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => void send(s)} className="rounded-xl border bg-card p-3 text-left text-sm hover:bg-accent">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto grid max-w-3xl gap-5">
            {messages.map((m) => (
              <Bubble key={m.id} m={m} streaming={m.id === streamingId} userName={userName} avatar={profile?.avatar_url} />
            ))}
          </div>
        )}
      </div>

      <div className="pb-safe border-t bg-background px-3 pt-3">
        <div className="mx-auto max-w-3xl">
          {attachments.length || uploading ? (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {attachments.map((a) => (
                <span key={a.url} className="flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs">
                  <FileText className="size-3" /> <span className="max-w-40 truncate">{a.name}</span>
                  <button aria-label={`Remove ${a.name}`} onClick={() => setAttachments((all) => all.filter((x) => x.url !== a.url))}>
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              {uploading ? <span className="flex items-center gap-1 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Uploading…</span> : null}
            </div>
          ) : null}
          <div className="flex items-end gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Attach a file" disabled={attachments.length >= 3 || uploading}>
                  <Paperclip />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start">
                <DropdownMenuItem onSelect={() => fileRef.current?.click()}><Upload /> Upload image, PDF or text</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setPickerOpen(true)}><FolderOpen /> Choose from My files</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,text/*,.md"
              className="hidden"
              onChange={(e) => void uploadAttachment(e.target.files?.[0])}
            />
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              aria-label="Ask the assistant"
              placeholder="Ask anything about your studies…"
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send();
                }
              }}
              className="max-h-52 min-h-10 flex-1 resize-none rounded-2xl border border-input bg-card px-4 py-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            />
            {streamingId ? (
              <Button size="icon" variant="outline" className="rounded-full" aria-label="Stop" onClick={() => abortRef.current?.abort()}>
                <Square />
              </Button>
            ) : (
              <Button size="icon" className="rounded-full" aria-label="Send" onClick={() => void send()} disabled={!input.trim() || uploading}>
                <Send />
              </Button>
            )}
          </div>
          <p className="mt-1.5 text-center text-[11px] text-muted-foreground">The assistant can make mistakes. Check important answers against your course material.</p>
        </div>
      </div>

      <FilePickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        accept={isAssistantReadable}
        onPick={(f) => setAttachments((a) => [...a, { url: f.file_url, type: f.file_type, name: f.original_name }].slice(0, 3))}
      />
    </div>
  );
}
