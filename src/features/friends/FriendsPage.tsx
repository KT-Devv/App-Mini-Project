import { useState } from 'react';
import { Check, Clock, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/feedback';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { displayName, timeAgo } from '@/lib/utils';
import { useFriendships, useRemoveFriend, useRespondFriend, useSendFriendRequest, type Friendship } from './api';

function Row({ f }: { f: Friendship }) {
  const respond = useRespondFriend();
  const remove = useRemoveFriend();
  const name = displayName(f.other);
  return (
    <div className="flex items-center gap-3 p-3">
      <UserAvatar name={name} src={f.other.avatar_url} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {f.status === 'pending' ? (f.incoming ? 'Wants to be friends' : 'Request sent') : `Friends since ${timeAgo(f.created_at)}`}
        </p>
      </div>
      {f.status === 'pending' && f.incoming ? (
        <div className="flex gap-1">
          <Button size="sm" onClick={() => respond.mutate({ id: f.id, status: 'accepted' }, { onSuccess: () => toast.success(`You and ${name} are now friends`) })}>
            <Check /> Accept
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Decline" onClick={() => remove.mutate(f.id)}>
            <X />
          </Button>
        </div>
      ) : f.status === 'pending' ? (
        <Button size="sm" variant="ghost" onClick={() => remove.mutate(f.id)}>Cancel</Button>
      ) : f.status === 'accepted' ? (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Remove ${name}`}
          onClick={() => confirm(`Remove ${name} from your friends?`) && remove.mutate(f.id)}
        >
          <UserMinus />
        </Button>
      ) : (
        <Badge variant="destructive">Blocked</Badge>
      )}
    </div>
  );
}

function List({ items, empty }: { items: Friendship[]; empty: React.ReactNode }) {
  if (!items.length) return <>{empty}</>;
  return <Card className="divide-y">{items.map((f) => <Row key={f.id} f={f} />)}</Card>;
}

export default function FriendsPage() {
  const [identifier, setIdentifier] = useState('');
  const { data, isLoading, error, refetch } = useFriendships();
  const send = useSendFriendRequest();
  const friends = (data ?? []).filter((f) => f.status === 'accepted');
  const incoming = (data ?? []).filter((f) => f.status === 'pending' && f.incoming);
  const outgoing = (data ?? []).filter((f) => f.status === 'pending' && !f.incoming);

  return (
    <>
      <PageHeader title="Friends" description="Add classmates so you can invite them to rooms." />
      <Card className="mb-5 p-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!identifier.trim()) return;
            send.mutate(identifier, {
              onSuccess: (name) => {
                toast.success(`Request sent to ${name}`);
                setIdentifier('');
              },
              onError: (err) => toast.error(err.message),
            });
          }}
        >
          <Input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Email or username" aria-label="Email or username" />
          <Button type="submit" disabled={send.isPending}><UserPlus /> Add</Button>
        </form>
      </Card>
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="grid gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : (
        <Tabs defaultValue={incoming.length ? 'requests' : 'friends'}>
          <TabsList>
            <TabsTrigger value="friends">Friends ({friends.length})</TabsTrigger>
            <TabsTrigger value="requests">Requests {incoming.length ? <Badge className="ml-1">{incoming.length}</Badge> : null}</TabsTrigger>
            <TabsTrigger value="sent">Sent ({outgoing.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="friends">
            <List items={friends} empty={<EmptyState icon={Users} title="No friends yet" description="Add someone by email or username above." />} />
          </TabsContent>
          <TabsContent value="requests">
            <List items={incoming} empty={<EmptyState icon={UserPlus} title="No requests" description="Friend requests you receive show up here." />} />
          </TabsContent>
          <TabsContent value="sent">
            <List items={outgoing} empty={<EmptyState icon={Clock} title="Nothing pending" />} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
