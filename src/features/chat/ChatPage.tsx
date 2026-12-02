import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Hash, LogOut, MessageSquare, MoreVertical, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { EmptyState, ErrorState, Spinner } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import { useUser } from '@/features/auth/provider';
import { useProfiles } from '@/features/profile/api';
import { recordFileShare } from '@/features/files/api';
import { RoomList } from './RoomList';
import { MessageItem } from './MessageItem';
import { Composer, type ComposerSubmit } from './Composer';
import { InviteDialog } from './InviteDialog';
import { useJoinRoom, useLeaveRoom, useMessages, useRoom, useRoomMembers, useSendMessage } from './api';

const GROUP_WINDOW_MS = 5 * 60_000;

function RoomView({ roomId }: { roomId: string }) {
  const user = useUser();
  const navigate = useNavigate();
  const room = useRoom(roomId);
  const members = useRoomMembers(roomId);
  const messages = useMessages(roomId);
  const send = useSendMessage(roomId);
  const join = useJoinRoom();
  const leave = useLeaveRoom();
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const memberIds = useMemo(() => (members.data ?? []).map((m) => m.user_id), [members.data]);
  const authorIds = useMemo(() => [...memberIds, ...(messages.data ?? []).map((m) => m.user_id)], [memberIds, messages.data]);
  const { data: profiles } = useProfiles(authorIds);
  const memberProfiles = useMemo(() => memberIds.map((id) => profiles?.get(id)).filter((p) => !!p), [memberIds, profiles]);
  const isMember = memberIds.includes(user.id);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.data]);

  useEffect(() => {
    stickToBottom.current = true;
  }, [roomId]);

  if (room.isLoading || members.isLoading) {
    return <div className="flex flex-1 items-center justify-center"><Spinner /></div>;
  }
  if (room.error) return <div className="p-4"><ErrorState error={room.error} onRetry={() => room.refetch()} /></div>;
  if (!room.data) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState icon={Hash} title="Room not found" description="It may have been closed, or you don't have access." action={<Button asChild variant="outline"><Link to="/chat">Back to rooms</Link></Button>} />
      </div>
    );
  }

  const r = room.data;

  async function handleSubmit(v: ComposerSubmit) {
    const message = await send.mutateAsync({
      content: v.content || (v.personalFile ? `Shared file: ${v.personalFile.original_name}` : ''),
      file: v.file,
      attachment: v.personalFile
        ? { url: v.personalFile.file_url, name: v.personalFile.original_name, type: v.personalFile.file_type, size: v.personalFile.file_size }
        : undefined,
      mentionIds: v.mentionIds,
      roomName: r.name,
    });
    stickToBottom.current = true;
    if (v.personalFile) void recordFileShare(v.personalFile.id, roomId, user.id, message.id);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b px-2 py-2">
        <Button variant="ghost" size="icon" className="lg:hidden" asChild aria-label="Back to rooms">
          <Link to="/chat"><ArrowLeft /></Link>
        </Button>
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Hash className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold">{r.name}</h1>
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <Users className="size-3" /> {memberIds.length} member{memberIds.length === 1 ? '' : 's'}
            {r.description ? <> · {r.description}</> : null}
          </p>
        </div>
        {isMember ? (
          <>
            <InviteDialog roomId={roomId} roomName={r.name} memberIds={memberIds} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Room options"><MoreVertical /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  className="text-destructive"
                  onSelect={() =>
                    leave.mutate(roomId, {
                      onSuccess: () => {
                        toast.success(`Left #${r.name}`);
                        navigate('/chat');
                      },
                      onError: (e) => toast.error(e.message),
                    })
                  }
                >
                  <LogOut /> Leave room
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : null}
      </div>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 overflow-y-auto px-3 py-2"
        aria-live="polite"
      >
        {messages.isLoading ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : messages.error ? (
          <ErrorState error={messages.error} onRetry={() => messages.refetch()} />
        ) : messages.data!.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <EmptyState icon={MessageSquare} title="Start the conversation" description="Say hello, ask a question, or share your notes. Type @ to mention someone." className="border-none" />
          </div>
        ) : (
          messages.data!.map((m, i) => {
            const prev = messages.data![i - 1];
            const grouped =
              !!prev && prev.user_id === m.user_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < GROUP_WINDOW_MS;
            return <MessageItem key={m.id} message={m} author={profiles?.get(m.user_id ?? '')} mine={m.user_id === user.id} grouped={grouped} />;
          })
        )}
      </div>

      {isMember ? (
        <Composer placeholder={`Message #${r.name}`} members={memberProfiles} onSubmit={handleSubmit} />
      ) : (
        <div className="pb-safe flex items-center justify-between gap-3 border-t px-4 pt-3">
          <p className="text-sm text-muted-foreground">Join this room to send messages.</p>
          <Button onClick={() => join.mutate(roomId, { onError: (e) => toast.error(e.message) })} disabled={join.isPending}>
            Join room
          </Button>
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  const { roomId } = useParams();
  return (
    <div className="flex h-[calc(100dvh-3.5rem-4.25rem)] min-h-0 lg:h-[calc(100dvh-3.5rem)]">
      <aside className={cn('w-full shrink-0 border-r lg:block lg:w-72', roomId ? 'hidden' : 'block')}>
        <RoomList />
      </aside>
      <section className={cn('min-w-0 flex-1 flex-col', roomId ? 'flex' : 'hidden lg:flex')}>
        {roomId ? (
          <RoomView key={roomId} roomId={roomId} />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState icon={MessageSquare} title="Pick a room" description="Choose a room on the left, or create a new one." className="border-none" />
          </div>
        )}
      </section>
    </div>
  );
}
