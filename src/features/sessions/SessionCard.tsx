import { useNavigate } from 'react-router';
import { format } from 'date-fns';
import { CalendarClock, Crown, Share2, Users, Video } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { UserAvatar } from '@/components/ui/avatar';
import { displayName } from '@/lib/utils';
import { useUser } from '@/features/auth/provider';
import type { PublicProfile } from '@/features/profile/api';
import { sessionHostId, sessionStatus, useEndSession, useJoinSession, useLeaveSession, type StudySession } from './api';

export function SessionCard({ session, host }: { session: StudySession; host?: PublicProfile }) {
  const user = useUser();
  const navigate = useNavigate();
  const join = useJoinSession();
  const leave = useLeaveSession();
  const end = useEndSession();
  const status = sessionStatus(session);
  const joined = session.participants.some((p) => p.user_id === user.id);
  const isHost = sessionHostId(session) === user.id;
  const count = session.participants.length;
  const full = !!session.max_participants && count >= session.max_participants && !joined;

  async function enter() {
    try {
      await join.mutateAsync(session);
      navigate(`/sessions/${session.id}/live`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function share() {
    const url = `${window.location.origin}/sessions/${session.id}/live`;
    const text = `Join my StudySphere session: ${session.title}`;
    try {
      if (navigator.share) await navigator.share({ title: session.title, text, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied');
      }
    } catch {
      /* share sheet dismissed */
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            {status === 'live' ? (
              <Badge variant="success"><span className="size-1.5 animate-pulse rounded-full bg-current" /> Live</Badge>
            ) : (
              <Badge variant="secondary"><CalendarClock className="size-3" /> {format(new Date(session.scheduled_for!), 'EEE d MMM, HH:mm')}</Badge>
            )}
            <Badge variant="outline">{session.subject}</Badge>
          </div>
          <h3 className="truncate font-semibold">{session.title}</h3>
          {session.description ? <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{session.description}</p> : null}
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => void share()} aria-label="Share session">
          <Share2 />
        </Button>
      </div>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <UserAvatar name={displayName(host)} src={host?.avatar_url} size="sm" className="size-5 text-[9px]" />
          {isHost ? 'You' : displayName(host)} {isHost ? <Crown className="size-3 text-amber-500" /> : null}
        </span>
        <span className="flex items-center gap-1">
          <Users className="size-3.5" /> {count}{session.max_participants ? `/${session.max_participants}` : ''}
        </span>
      </div>

      <div className="mt-auto flex gap-2">
        {status === 'live' ? (
          <Button className="flex-1" onClick={() => void enter()} disabled={full || join.isPending}>
            <Video /> {full ? 'Full' : joined ? 'Rejoin' : 'Join'}
          </Button>
        ) : joined ? (
          <Button variant="outline" className="flex-1" onClick={() => leave.mutate(session.id)} disabled={isHost}>
            {isHost ? "You're hosting" : 'Cancel RSVP'}
          </Button>
        ) : (
          <Button variant="outline" className="flex-1" disabled={full || join.isPending} onClick={() => join.mutate(session, { onSuccess: () => toast.success("You're in"), onError: (e) => toast.error(e.message) })}>
            {full ? 'Full' : 'RSVP'}
          </Button>
        )}
        {isHost ? (
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={() => {
              if (confirm('End this session for everyone?')) end.mutate(session.id, { onSuccess: () => toast.success('Session ended') });
            }}
          >
            End
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
