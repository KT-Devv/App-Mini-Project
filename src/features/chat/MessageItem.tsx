import { memo } from 'react';
import { Download, FileText } from 'lucide-react';
import { UserAvatar } from '@/components/ui/avatar';
import { cn, displayName, formatBytes, messageTime } from '@/lib/utils';
import type { PublicProfile } from '@/features/profile/api';
import type { ChatMessage } from './api';

const TOKEN = /(@[\w.-]+|https?:\/\/[^\s]+)/g;

function RichText({ text, mine }: { text: string; mine: boolean }) {
  return (
    <>
      {text.split(TOKEN).map((part, i) => {
        if (part.startsWith('@') && part.length > 1)
          return (
            <span key={i} className={cn('rounded px-0.5 font-medium', mine ? 'bg-white/20' : 'bg-primary/10 text-primary')}>
              {part}
            </span>
          );
        if (/^https?:\/\//.test(part))
          return (
            <a key={i} href={part} target="_blank" rel="noreferrer" className="break-all underline underline-offset-2">
              {part}
            </a>
          );
        return part;
      })}
    </>
  );
}

interface Props {
  message: ChatMessage;
  author?: PublicProfile;
  mine: boolean;
  /** Hide avatar and name when the previous message is from the same person. */
  grouped: boolean;
}

export const MessageItem = memo(function MessageItem({ message, author, mine, grouped }: Props) {
  const name = displayName(author);
  const isImage = message.message_type === 'image' && message.file_url;
  const isFile = message.message_type === 'file' && message.file_url;
  const caption = message.content && !/^Shared file: /.test(message.content) ? message.content : '';

  return (
    <div className={cn('flex gap-2', mine && 'flex-row-reverse', grouped ? 'mt-0.5' : 'mt-3')}>
      <div className="w-8 shrink-0">{!grouped && !mine ? <UserAvatar name={name} src={author?.avatar_url} size="sm" /> : null}</div>
      <div className={cn('flex max-w-[78%] flex-col', mine ? 'items-end' : 'items-start')}>
        {!grouped ? (
          <div className={cn('mb-1 flex items-baseline gap-2 text-xs text-muted-foreground', mine && 'flex-row-reverse')}>
            <span className="font-medium text-foreground">{mine ? 'You' : name}</span>
            <time dateTime={message.created_at}>{messageTime(message.created_at)}</time>
          </div>
        ) : null}
        {isImage ? (
          <a href={message.file_url!} target="_blank" rel="noreferrer" className="mb-1 block overflow-hidden rounded-xl border">
            <img src={message.file_url!} alt={message.file_name ?? 'Shared image'} loading="lazy" className="max-h-72 w-auto object-cover" />
          </a>
        ) : null}
        {isFile ? (
          <a
            href={message.file_url!}
            target="_blank"
            rel="noreferrer"
            download={message.file_name ?? undefined}
            className="mb-1 flex items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground hover:bg-accent"
          >
            <FileText className="size-8 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block max-w-56 truncate text-sm font-medium">{message.file_name}</span>
              <span className="text-xs text-muted-foreground">{formatBytes(message.file_size)}</span>
            </span>
            <Download className="size-4 text-muted-foreground" />
          </a>
        ) : null}
        {caption || (!isImage && !isFile) ? (
          <div
            className={cn(
              'whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm',
              mine ? 'rounded-tr-md bg-primary text-primary-foreground' : 'rounded-tl-md bg-secondary text-secondary-foreground',
            )}
          >
            <RichText text={caption || message.content} mine={mine} />
          </div>
        ) : null}
      </div>
    </div>
  );
});
