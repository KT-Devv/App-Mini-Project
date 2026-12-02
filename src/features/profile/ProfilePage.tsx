import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, Camera, FolderOpen, LogOut, MessageSquare, Monitor, Moon, Pencil, Sun, Users, Video } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { UserAvatar } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/feedback';
import { useTheme, type Theme } from '@/app/theme';
import { uploadFile } from '@/lib/storage';
import { cn, displayName } from '@/lib/utils';
import { useUser } from '@/features/auth/provider';
import { signOut } from '@/features/auth/api';
import { useMyProfile, useMyStats, useUpdateProfile } from './api';

export default function ProfilePage() {
  const user = useUser();
  const { data: profile, isLoading } = useMyProfile();
  const { data: stats } = useMyStats();
  const update = useUpdateProfile();
  const { theme, setTheme } = useTheme();
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const name = displayName(profile ?? { email: user.email });

  async function changeAvatar(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) return void toast.error('Choose an image');
    setUploading(true);
    try {
      const { url } = await uploadFile(file, `avatars/${user.id}`);
      await update.mutateAsync({ avatar_url: url });
      toast.success('Photo updated');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const next = username.trim();
    if (next.length < 2 || next.length > 32) return void toast.error('Usernames are 2 to 32 characters');
    try {
      await update.mutateAsync({ username: next });
      setEditing(false);
      toast.success('Username updated');
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const statItems = [
    { label: 'Sessions', value: stats?.sessions, icon: Video, to: '/sessions' },
    { label: 'Messages', value: stats?.messages, icon: MessageSquare, to: '/chat' },
    { label: 'Resources', value: stats?.resources, icon: BookOpen, to: '/resources' },
    { label: 'Files', value: stats?.files, icon: FolderOpen, to: '/files' },
  ];
  const themes: { value: Theme; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="grid gap-4">
      <Card className="p-5">
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <div className="relative">
            <UserAvatar name={name} src={profile?.avatar_url} size="xl" />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              aria-label="Change photo"
              className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow disabled:opacity-60"
            >
              <Camera className="size-4" />
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void changeAvatar(e.target.files?.[0])} />
          </div>
          <div className="min-w-0 flex-1">
            {isLoading ? (
              <Skeleton className="h-7 w-40" />
            ) : editing ? (
              <form onSubmit={saveName} className="flex gap-2">
                <Input autoFocus value={username} onChange={(e) => setUsername(e.target.value)} aria-label="Username" />
                <Button type="submit" disabled={update.isPending}>Save</Button>
                <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              </form>
            ) : (
              <div className="flex items-center justify-center gap-2 sm:justify-start">
                <h1 className="truncate text-2xl font-bold">{name}</h1>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Edit username"
                  onClick={() => {
                    setUsername(profile?.username ?? '');
                    setEditing(true);
                  }}
                >
                  <Pencil />
                </Button>
              </div>
            )}
            <p className="mt-1 truncate text-sm text-muted-foreground">{user.email}</p>
            {profile?.created_at ? (
              <p className="text-xs text-muted-foreground">Member since {new Date(profile.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
            ) : null}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statItems.map((s) => (
          <Link key={s.label} to={s.to}>
            <Card className="p-4 transition-colors hover:bg-accent">
              <s.icon className="mb-2 size-5 text-primary" />
              <p className="text-2xl font-bold tabular-nums">{s.value ?? '–'}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2">
            {themes.map((t) => (
              <button
                key={t.value}
                onClick={() => setTheme(t.value)}
                className={cn('flex flex-col items-center gap-1.5 rounded-lg border p-3 text-sm', theme === t.value && 'border-primary bg-primary/5 text-primary')}
              >
                <t.icon className="size-5" /> {t.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="divide-y">
        <Link to="/friends" className="flex items-center gap-3 p-4 text-sm hover:bg-accent"><Users className="size-4 text-muted-foreground" /> Friends</Link>
        <Link to="/files" className="flex items-center gap-3 p-4 text-sm hover:bg-accent"><FolderOpen className="size-4 text-muted-foreground" /> My files</Link>
        <button onClick={() => signOut().catch((e: Error) => toast.error(e.message))} className="flex w-full items-center gap-3 p-4 text-sm text-destructive hover:bg-destructive/5">
          <LogOut className="size-4" /> Sign out
        </button>
      </Card>
    </div>
  );
}
