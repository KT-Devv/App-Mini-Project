import { NavLink } from 'react-router';
import { Compass, Hash, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import { CreateRoomDialog } from './CreateRoomDialog';
import { useAllRooms, useJoinRoom, useMyRooms } from './api';

export function RoomList() {
  const mine = useMyRooms();
  const all = useAllRooms();
  const join = useJoinRoom();
  const myIds = new Set((mine.data ?? []).map((r) => r.id));
  const discover = (all.data ?? []).filter((r) => !myIds.has(r.id)).slice(0, 8);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-lg font-semibold">Rooms</h2>
        <CreateRoomDialog />
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-28 lg:pb-4">
        {mine.isLoading ? (
          <div className="grid gap-2 px-2">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}
          </div>
        ) : mine.error ? (
          <div className="px-2"><ErrorState error={mine.error} onRetry={() => mine.refetch()} /></div>
        ) : mine.data!.length === 0 ? (
          <div className="px-2">
            <EmptyState icon={MessageSquare} title="No rooms yet" description="Create one, join one below, or open an invite link." />
          </div>
        ) : (
          <ul className="grid gap-0.5">
            {mine.data!.map((room) => (
              <li key={room.id}>
                <NavLink
                  to={`/chat/${room.id}`}
                  className={({ isActive }) =>
                    cn('flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-accent', isActive && 'bg-primary/10 text-primary hover:bg-primary/10')
                  }
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary">
                    <Hash className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{room.name}</span>
                    {room.description ? <span className="block truncate text-xs text-muted-foreground">{room.description}</span> : null}
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
        )}

        {discover.length > 0 ? (
          <div className="mt-6">
            <p className="flex items-center gap-1.5 px-3 pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <Compass className="size-3.5" /> Discover
            </p>
            <ul className="grid gap-0.5">
              {discover.map((room) => (
                <li key={room.id} className="flex items-center gap-3 rounded-lg px-3 py-2">
                  <Hash className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate text-sm">{room.name}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={join.isPending}
                    onClick={() =>
                      join.mutate(room.id, {
                        onSuccess: () => toast.success(`Joined #${room.name}`),
                        onError: (e) => toast.error(e.message),
                      })
                    }
                  >
                    Join
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
