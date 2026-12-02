import { Link } from 'react-router';
import { ArrowRight, BookOpen, Hash, MessageSquare, Sparkles, Video } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/feedback';
import { displayName, greeting, timeAgo } from '@/lib/utils';
import { useMyProfile, useMyStats } from '@/features/profile/api';
import { useMyRooms } from '@/features/chat/api';
import { sessionStatus, useSessions } from '@/features/sessions/api';
import { useResources } from '@/features/resources/api';
import { useUser } from '@/features/auth/provider';

const ACTIONS = [
  { to: '/assistant', label: 'Ask the assistant', icon: Sparkles, tint: 'bg-violet-500/10 text-violet-600 dark:text-violet-400' },
  { to: '/sessions', label: 'Join a session', icon: Video, tint: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  { to: '/chat', label: 'Open chat', icon: MessageSquare, tint: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  { to: '/resources', label: 'Browse resources', icon: BookOpen, tint: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
];

function Section({ title, to, children }: { title: string; to: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <Link to={to} className="flex items-center gap-1 text-sm text-primary hover:underline">
          See all <ArrowRight className="size-3.5" />
        </Link>
      </div>
      {children}
    </section>
  );
}

export default function HomePage() {
  const user = useUser();
  const { data: profile } = useMyProfile();
  const { data: stats } = useMyStats();
  const rooms = useMyRooms();
  const sessions = useSessions();
  const resources = useResources();
  const live = (sessions.data ?? []).filter((s) => sessionStatus(s) === 'live').slice(0, 3);

  return (
    <div className="grid gap-6">
      <Card className="overflow-hidden border-none bg-gradient-to-br from-primary to-violet-600 p-5 text-primary-foreground dark:from-primary/80 dark:to-violet-800">
        <p className="text-sm opacity-90">{greeting()},</p>
        <h1 className="text-2xl font-bold">{displayName(profile ?? { email: user.email })}</h1>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            ['Sessions', stats?.sessions],
            ['Messages', stats?.messages],
            ['Resources', stats?.resources],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-white/15 py-2">
              <p className="text-xl font-bold tabular-nums">{value ?? '–'}</p>
              <p className="text-xs opacity-90">{label}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ACTIONS.map((a) => (
          <Link key={a.to} to={a.to}>
            <Card className="flex h-full flex-col gap-2 p-4 transition-colors hover:bg-accent">
              <span className={`flex size-10 items-center justify-center rounded-lg ${a.tint}`}>
                <a.icon className="size-5" />
              </span>
              <span className="text-sm font-medium">{a.label}</span>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Live sessions" to="/sessions">
          {sessions.isLoading ? (
            <Skeleton className="h-20" />
          ) : live.length === 0 ? (
            <Card className="p-4 text-sm text-muted-foreground">No one is studying live right now. Start a session and others can join.</Card>
          ) : (
            <Card className="divide-y">
              {live.map((s) => (
                <Link key={s.id} to="/sessions" className="flex items-center gap-3 p-3 hover:bg-accent">
                  <span className="size-2 shrink-0 animate-pulse rounded-full bg-success" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{s.title}</span>
                    <span className="text-xs text-muted-foreground">{s.subject} · {s.participants.length} studying</span>
                  </span>
                </Link>
              ))}
            </Card>
          )}
        </Section>

        <Section title="Your rooms" to="/chat">
          {rooms.isLoading ? (
            <Skeleton className="h-20" />
          ) : !rooms.data?.length ? (
            <Card className="p-4 text-sm text-muted-foreground">You haven't joined any rooms yet.</Card>
          ) : (
            <Card className="divide-y">
              {rooms.data.slice(0, 4).map((r) => (
                <Link key={r.id} to={`/chat/${r.id}`} className="flex items-center gap-3 p-3 hover:bg-accent">
                  <Hash className="size-4 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
            </Card>
          )}
        </Section>
      </div>

      <Section title="New resources" to="/resources">
        {resources.isLoading ? (
          <Skeleton className="h-20" />
        ) : !resources.data?.length ? (
          <Card className="p-4 text-sm text-muted-foreground">No resources shared yet.</Card>
        ) : (
          <Card className="divide-y">
            {resources.data.slice(0, 4).map((r) => (
              <Link key={r.id} to={`/resources?q=${encodeURIComponent(r.title)}`} className="flex items-center gap-3 p-3 hover:bg-accent">
                <BookOpen className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.title}</span>
                <Badge variant="outline">{r.subject}</Badge>
                <span className="hidden text-xs text-muted-foreground sm:inline">{timeAgo(r.created_at)}</span>
              </Link>
            ))}
          </Card>
        )}
      </Section>
    </div>
  );
}
