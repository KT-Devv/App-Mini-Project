// StudySphere AI assistant: authenticates the caller, then streams a Claude reply
// back as newline-delimited JSON. The Anthropic key never reaches the browser.
//
// Deploy:  npx supabase functions deploy ai-assistant
// Secret:  npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
import Anthropic from 'npm:@anthropic-ai/sdk@^1.16.0';
import { createClient } from 'npm:@supabase/supabase-js@^2.120.0';

const MODEL = 'claude-opus-5-5';
const MAX_MESSAGES = 40;
const MAX_CHARS_PER_MESSAGE = 8_000;
const MAX_TOTAL_CHARS = 60_000;
const MAX_ATTACHMENTS = 3;

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const TEXT_TYPES = /^(text\/|application\/(json|x-markdown|markdown))/;

const SUBJECT_HINTS: Record<string, string> = {
  Mathematics: 'Show each step of working. Check the final answer.',
  Physics: 'State the principle used, keep units through every step, and sanity-check magnitudes.',
  Chemistry: 'Balance equations and name the concepts (moles, equilibrium, mechanisms) you rely on.',
  Biology: 'Connect structure to function and use correct terminology.',
  'Computer Science': 'Prefer short, runnable code examples and explain complexity where relevant.',
};

const SYSTEM_PROMPT = `You are the study assistant inside StudySphere, an app university students use to study together.

How to help:
- Teach, don't just answer. Explain the idea behind a solution so the student could solve the next one alone.
- For homework-style problems, walk through the reasoning step by step. If the student only wants a hint, give a hint.
- Match length to the question: a quick fact gets a sentence or two; a concept or worked problem gets a structured explanation.
- Use Markdown: short paragraphs, lists for steps, fenced code blocks for code. Write maths in plain text or Unicode (x², √, ∫, ≤) rather than LaTeX, because the app does not render LaTeX.
- When the student attaches notes, slides or images, ground your answer in them and say which part you are using.
- If you are unsure or a question depends on their specific course, say so and suggest what to check.
- Keep it academic and encouraging. If asked for something unrelated to studying, help briefly and politely.`;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface Attachment {
  url: string;
  type: string;
  name: string;
}
interface Body {
  messages: { role: 'user' | 'assistant'; content: string }[];
  subject?: string;
  attachments?: Attachment[];
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

function validate(body: unknown): Body | string {
  const b = body as Body;
  if (!b || !Array.isArray(b.messages) || b.messages.length === 0) return 'messages is required';
  if (b.messages.length > MAX_MESSAGES) return `At most ${MAX_MESSAGES} messages per request`;
  let total = 0;
  for (const m of b.messages) {
    if ((m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') return 'Invalid message';
    if (m.content.length > MAX_CHARS_PER_MESSAGE) return 'A message is too long';
    total += m.content.length;
  }
  if (total > MAX_TOTAL_CHARS) return 'Conversation is too long. Start a new chat.';
  if (b.messages[0].role !== 'user' || b.messages.at(-1)!.role !== 'user') return 'Conversation must start and end with a user message';
  if (b.attachments && (!Array.isArray(b.attachments) || b.attachments.length > MAX_ATTACHMENTS)) return 'Too many attachments';
  return b;
}

/** Turns an uploaded file into a content block Claude can read. Only files in this project's storage are accepted. */
async function toBlock(a: Attachment, storagePrefix: string): Promise<Anthropic.Beta.BetaContentBlockParam | null> {
  if (typeof a.url !== 'string' || !a.url.startsWith(storagePrefix)) return null;
  if (IMAGE_TYPES.has(a.type)) return { type: 'image', source: { type: 'url', url: a.url } };
  if (a.type === 'application/pdf') return { type: 'document', source: { type: 'url', url: a.url }, title: a.name };
  if (TEXT_TYPES.test(a.type)) {
    const res = await fetch(a.url);
    if (!res.ok) return null;
    const text = (await res.text()).slice(0, 100_000);
    return { type: 'document', source: { type: 'text', media_type: 'text/plain', data: text }, title: a.name };
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json(401, { error: 'Sign in to use the assistant' });

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return json(500, { error: 'The assistant is not configured (missing ANTHROPIC_API_KEY).' });

  let parsed: Body | string;
  try {
    parsed = validate(await req.json());
  } catch {
    return json(400, { error: 'Invalid JSON' });
  }
  if (typeof parsed === 'string') return json(400, { error: parsed });

  const storagePrefix = `${supabaseUrl}/storage/v1/object/public/uploads/`;
  const blocks = (await Promise.all((parsed.attachments ?? []).map((a) => toBlock(a, storagePrefix)))).filter(
    (b): b is Anthropic.Beta.BetaContentBlockParam => b !== null,
  );

  const messages: Anthropic.Beta.BetaMessageParam[] = parsed.messages.map((m, i) =>
    i === parsed.messages.length - 1 && blocks.length
      ? { role: 'user', content: [...blocks, { type: 'text', text: m.content }] }
      : { role: m.role, content: m.content },
  );

  const subject = parsed.subject && SUBJECT_HINTS[parsed.subject] ? parsed.subject : undefined;
  const system = subject ? `${SYSTEM_PROMPT}\n\nThe student is studying ${subject}. ${SUBJECT_HINTS[subject]}` : SYSTEM_PROMPT;

  const client = new Anthropic({ apiKey });
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: Record<string, unknown>) => controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      try {
        const stream = client.beta.messages.stream(
          {
            model: MODEL,
            max_tokens: 16_000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            output_config: { effort: 'medium' },
            system,
            messages,
          },
          { signal: req.signal },
        );
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            send({ type: 'delta', text: event.delta.text });
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === 'refusal') {
          send({ type: 'error', message: "I can't help with that request. Try rephrasing it or asking about a different topic." });
        } else if (final.stop_reason === 'max_tokens') {
          send({ type: 'delta', text: '\n\n_(Reply cut short. Ask me to continue.)_' });
        }
        send({ type: 'done' });
      } catch (err) {
        if (err instanceof Anthropic.RateLimitError) {
          send({ type: 'error', message: 'The assistant is busy right now. Try again in a minute.' });
        } else if (err instanceof Anthropic.APIError) {
          console.error('Anthropic API error', err.status, err.message);
          send({ type: 'error', message: 'The assistant ran into a problem. Please try again.' });
        } else if (!req.signal.aborted) {
          console.error('Unexpected error', err);
          send({ type: 'error', message: 'Something went wrong. Please try again.' });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    headers: { ...cors, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
});
