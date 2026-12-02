import { useNavigate } from 'react-router';
import { CalendarClock, Video } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/feedback';
import { useProfiles } from '@/features/profile/api';
import { CreateSessionDialog } from './CreateSessionDialog';
import { SessionCard } from './SessionCard';
import { sessionHostId, sessionStatus, useSessions } from './api';

export default function SessionsPage() {
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useSessions();
  const { data: profiles } = useProfiles((data ?? []).map(sessionHostId));
  const live = (data ?? []).filter((s) => sessionStatus(s) === 'live');
  const upcoming = (data ?? []).filter((s) => sessionStatus(s) === 'scheduled');

  return (
    <>
      <PageHeader
        title="Study sessions"
        description="Join a live video session or plan one with your classmates."
        actions={<CreateSessionDialog onCreated={(id) => navigate(`/sessions/${id}/live`)} />}
      />
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : null}
      <section className="mb-8">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <span className="size-2 rounded-full bg-success" /> Live now
          <span className="text-sm font-normal text-muted-foreground">{live.length}</span>
        </h2>
        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-44" />)}</div>
        ) : live.length === 0 ? (
          <EmptyState icon={Video} title="No live sessions" description="Start one and invite others to join you." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {live.map((s) => <SessionCard key={s.id} session={s} host={profiles?.get(sessionHostId(s) ?? '')} />)}
          </div>
        )}
      </section>
      <section>
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <CalendarClock className="size-4 text-muted-foreground" /> Upcoming
          <span className="text-sm font-normal text-muted-foreground">{upcoming.length}</span>
        </h2>
        {!isLoading && upcoming.length === 0 ? (
          <EmptyState icon={CalendarClock} title="Nothing scheduled" description="Schedule a session so others can RSVP ahead of time." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {upcoming.map((s) => <SessionCard key={s.id} session={s} host={profiles?.get(sessionHostId(s) ?? '')} />)}
          </div>
        )}
      </section>
    </>
  );
}
