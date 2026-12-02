import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';

export interface AssistantAttachment {
  url: string;
  type: string;
  name: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments?: AssistantAttachment[];
  error?: boolean;
}

const READABLE = /^(image\/(jpeg|png|gif|webp)|application\/pdf|text\/|application\/(json|markdown|x-markdown))/;

/** File types the assistant can read (images, PDFs, plain text). */
export function isAssistantReadable(type: string) {
  return READABLE.test(type);
}

type Event = { type: 'delta'; text: string } | { type: 'error'; message: string } | { type: 'done' };

/**
 * Sends the conversation to the `ai-assistant` Edge Function and calls `onText`
 * with each streamed chunk. Resolves when the reply is complete.
 */
export async function streamReply(
  history: AssistantMessage[],
  opts: { subject?: string; signal?: AbortSignal; onText: (chunk: string) => void },
) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Your session expired. Sign in again.');

  const last = history.at(-1);
  const res = await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/ai-assistant`, {
    method: 'POST',
    signal: opts.signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({
      subject: opts.subject,
      // Keep requests small: the most recent turns carry the context that matters.
      messages: history
        .filter((m) => !m.error && m.content.trim())
        .slice(-20)
        .map(({ role, content }) => ({ role, content })),
      attachments: last?.attachments,
    }),
  });

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `The assistant is unavailable (HTTP ${res.status}).`);
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as Event;
      if (event.type === 'delta') opts.onText(event.text);
      else if (event.type === 'error') throw new Error(event.message);
    }
  }
}
