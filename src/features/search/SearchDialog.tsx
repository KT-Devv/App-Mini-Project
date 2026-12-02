import { useDeferredValue, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Hash, Search, UserRound, Video } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/feedback';
import { supabase } from '@/lib/supabase';
import { displayName } from '@/lib/utils';

interface Result {
  id: string;
  kind: 'Room' | 'Session' | 'Resource' | 'Person';
  title: string;
  subtitle?: string | null;
  to: string;
}

const ICONS = { Room: Hash, Session: Video, Resource: BookOpen, Person: UserRound };

/** Escapes characters that have meaning inside a PostgREST `or` filter. */
function safe(term: string) {
  return term.replace(/[%,()*\\]/g, ' ').trim();
}

async function search(term: string): Promise<Result[]> {
  const q = `%${safe(term)}%`;
  const [rooms, sessions, resources, people] = await Promise.all([
    supabase.from('chat_rooms').select('id, name, description').eq('is_active', true).ilike('name', q).limit(5),
    supabase.from('study_sessions').select('id, title, subject').eq('is_active', true).or(`title.ilike.${q},subject.ilike.${q}`).limit(5),
    supabase.from('resources').select('id, title, subject').or(`title.ilike.${q},subject.ilike.${q}`).limit(5),
    supabase.from('profiles').select('id, username, email').ilike('username', q).limit(5),
  ]);
  return [
    ...(rooms.data ?? []).map((r) => ({ id: r.id, kind: 'Room' as const, title: r.name, subtitle: r.description, to: `/chat/${r.id}` })),
    ...(sessions.data ?? []).map((s) => ({ id: s.id, kind: 'Session' as const, title: s.title, subtitle: s.subject, to: '/sessions' })),
    ...(resources.data ?? []).map((r) => ({ id: r.id, kind: 'Resource' as const, title: r.title, subtitle: r.subject, to: `/resources?q=${encodeURIComponent(r.title)}` })),
    ...(people.data ?? []).map((p) => ({ id: p.id, kind: 'Person' as const, title: displayName(p), subtitle: null, to: '/friends' })),
  ];
}

export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [term, setTerm] = useState('');
  const deferred = useDeferredValue(term.trim());
  const navigate = useNavigate();
  const { data = [], isFetching } = useQuery({
    queryKey: ['search', deferred],
    queryFn: () => search(deferred),
    enabled: open && safe(deferred).length >= 2,
  });

  const go = (r: Result) => {
    onOpenChange(false);
    setTerm('');
    navigate(r.to);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:top-24 sm:translate-y-0">
        <DialogTitle className="sr-only">Search StudySphere</DialogTitle>
        <div className="flex items-center gap-2 border-b px-4">
          <Search className="size-4 text-muted-foreground" />
          <input
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search rooms, sessions, resources, people…"
            className="h-12 flex-1 bg-transparent text-sm outline-none"
            onKeyDown={(e) => e.key === 'Enter' && data[0] && go(data[0])}
          />
          {isFetching ? <Spinner className="size-4" /> : null}
        </div>
        <div className="max-h-[60dvh] overflow-y-auto p-2">
          {deferred.length < 2 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Type at least two characters.</p>
          ) : data.length === 0 && !isFetching ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No results for “{deferred}”.</p>
          ) : (
            data.map((r) => {
              const Icon = ICONS[r.kind];
              return (
                <button
                  key={`${r.kind}-${r.id}`}
                  onClick={() => go(r)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-accent"
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.title}</span>
                    {r.subtitle ? <span className="block truncate text-xs text-muted-foreground">{r.subtitle}</span> : null}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{r.kind}</span>
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
