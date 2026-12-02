import { Link, useNavigate, useParams } from 'react-router';
import { Hash, LinkIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/feedback';
import { FullScreenLoader } from '@/app/router';
import { displayName } from '@/lib/utils';
import { useAcceptInvitation, useInvitation } from './api';

export default function JoinRoomPage() {
  const { inviteCode } = useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useInvitation(inviteCode);
  const accept = useAcceptInvitation();

  if (isLoading) return <FullScreenLoader />;

  const expired = data?.invite.expires_at && new Date(data.invite.expires_at) < new Date();
  const invalid = !data || !data.room || expired || data.invite.status !== 'pending';

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      {invalid ? (
        <EmptyState
          icon={LinkIcon}
          title={expired ? 'This invitation has expired' : 'Invitation not found'}
          description="Ask the person who invited you for a new link."
          action={<Button asChild variant="outline"><Link to="/">Go home</Link></Button>}
          className="max-w-sm bg-card"
        />
      ) : (
        <Card className="w-full max-w-sm p-6 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Hash className="size-7" />
          </div>
          <p className="text-sm text-muted-foreground">{displayName(data.inviter)} invited you to join</p>
          <h1 className="mt-1 text-2xl font-bold">#{data.room!.name}</h1>
          {data.room!.description ? <p className="mt-2 text-sm text-muted-foreground">{data.room!.description}</p> : null}
          <div className="mt-6 grid gap-2">
            <Button
              size="lg"
              disabled={accept.isPending}
              onClick={() =>
                accept.mutate(data.invite, {
                  onSuccess: (roomId) => {
                    toast.success(`Welcome to #${data.room!.name}`);
                    navigate(`/chat/${roomId}`, { replace: true });
                  },
                  onError: (e) => toast.error(e.message),
                })
              }
            >
              Join room
            </Button>
            <Button variant="ghost" asChild><Link to="/">Not now</Link></Button>
          </div>
        </Card>
      )}
    </div>
  );
}
