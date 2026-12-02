import { useState } from 'react';
import { Check, Copy, Link2, Mail, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UserAvatar } from '@/components/ui/avatar';
import { EmptyState } from '@/components/ui/feedback';
import { cn, displayName } from '@/lib/utils';
import { useAcceptedFriends } from '@/features/friends/api';
import { useCreateInviteLink, useInviteUsers } from './api';

export function InviteDialog({ roomId, roomName, memberIds }: { roomId: string; roomName: string; memberIds: string[] }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [email, setEmail] = useState('');
  const createLink = useCreateInviteLink(roomId);
  const invite = useInviteUsers(roomId, roomName);
  const { data: friends = [] } = useAcceptedFriends();
  const invitable = friends.filter((f) => !memberIds.includes(f.other.id));

  async function copyLink() {
    try {
      const url = link ?? (await createLink.mutateAsync());
      setLink(url);
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      toast.error((e as Error).message || "Couldn't create a link");
    }
  }

  async function send(input: { userIds?: string[]; email?: string }) {
    try {
      const n = await invite.mutateAsync(input);
      toast.success(`Sent ${n} invitation${n === 1 ? '' : 's'}`);
      setSelected(new Set());
      setEmail('');
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Invite people">
          <UserPlus />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite to #{roomName}</DialogTitle>
          <DialogDescription>Invitations expire after 7 days.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="link">
          <TabsList>
            <TabsTrigger value="link"><Link2 className="size-4" /> Link</TabsTrigger>
            <TabsTrigger value="friends"><UserPlus className="size-4" /> Friends</TabsTrigger>
            <TabsTrigger value="email"><Mail className="size-4" /> Email</TabsTrigger>
          </TabsList>

          <TabsContent value="link" className="grid gap-3">
            <p className="text-sm text-muted-foreground">Anyone with the link can join after signing in.</p>
            <div className="flex gap-2">
              <Input readOnly value={link ?? 'Generate a link to share'} className="text-muted-foreground" />
              <Button onClick={() => void copyLink()} disabled={createLink.isPending}>
                {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="friends" className="grid gap-3">
            {invitable.length === 0 ? (
              <EmptyState icon={UserPlus} title="No friends to invite" description="Friends who aren't in this room yet will show here." />
            ) : (
              <>
                <ul className="grid max-h-64 gap-1 overflow-y-auto">
                  {invitable.map((f) => {
                    const on = selected.has(f.other.id);
                    return (
                      <li key={f.id}>
                        <button
                          onClick={() =>
                            setSelected((s) => {
                              const next = new Set(s);
                              if (on) next.delete(f.other.id);
                              else next.add(f.other.id);
                              return next;
                            })
                          }
                          className={cn('flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-accent', on && 'bg-primary/10')}
                        >
                          <UserAvatar name={displayName(f.other)} src={f.other.avatar_url} size="sm" />
                          <span className="flex-1 text-sm font-medium">{displayName(f.other)}</span>
                          {on ? <Check className="size-4 text-primary" /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <Button disabled={!selected.size || invite.isPending} onClick={() => void send({ userIds: [...selected] })}>
                  Invite {selected.size || ''}
                </Button>
              </>
            )}
          </TabsContent>

          <TabsContent value="email">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (/^\S+@\S+\.\S+$/.test(email)) void send({ email });
                else toast.error('Enter a valid email address');
              }}
            >
              <Input type="email" placeholder="classmate@university.edu" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Button type="submit" disabled={invite.isPending}>Invite</Button>
            </form>
            <p className="mt-2 text-xs text-muted-foreground">They'll see the invitation once they sign up with this email.</p>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
