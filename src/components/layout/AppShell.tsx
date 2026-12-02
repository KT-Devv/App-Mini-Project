import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { LogOut, Moon, Search, Sun, Monitor } from 'lucide-react';
import { toast } from 'sonner';
import { UserAvatar } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NotificationsMenu } from '@/features/notifications/NotificationsMenu';
import { SearchDialog } from '@/features/search/SearchDialog';
import { useMyProfile } from '@/features/profile/api';
import { signOut } from '@/features/auth/api';
import { useTheme, type Theme } from '@/app/theme';
import { Spinner } from '@/components/ui/feedback';
import { cn, displayName } from '@/lib/utils';
import { NAV } from './nav';

const LOGO = '/uploads/e6eb7e5b-37be-4300-9bbb-ed1fcef6aa7e.png';

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
      <img src={LOGO} alt="" className="size-8 rounded-lg" />
      <span>StudySphere</span>
    </Link>
  );
}

function UserMenu() {
  const { data: profile } = useMyProfile();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const name = displayName(profile);
  const themes: { value: Theme; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="rounded-full focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none" aria-label="Account menu">
          <UserAvatar name={name} src={profile?.avatar_url} size="sm" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-foreground">
          <p className="truncate font-semibold">{name}</p>
          <p className="truncate font-normal text-muted-foreground">{profile?.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {NAV.filter((n) => !n.primary).map((n) => (
          <DropdownMenuItem key={n.to} onSelect={() => navigate(n.to)}>
            <n.icon /> {n.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        {themes.map((t) => (
          <DropdownMenuItem key={t.value} onSelect={() => setTheme(t.value)} className={cn(theme === t.value && 'bg-accent')}>
            <t.icon /> {t.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => signOut().catch((e: Error) => toast.error(e.message))}
          className="text-destructive"
        >
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell() {
  const [searchOpen, setSearchOpen] = useState(false);
  const { pathname } = useLocation();
  const fullBleed = pathname.startsWith('/chat') || pathname.startsWith('/assistant');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card px-3 py-4 lg:flex">
        <div className="px-2">
          <Brand />
        </div>
        <nav className="mt-6 flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
                  isActive && 'bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary',
                )
              }
            >
              <n.icon className="size-4" />
              {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="pt-safe sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
          <div className="flex h-14 items-center gap-2 px-4">
            <div className="lg:hidden">
              <Brand />
            </div>
            <button
              onClick={() => setSearchOpen(true)}
              className="ml-auto flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground hover:bg-accent sm:w-64 lg:ml-0"
            >
              <Search className="size-4" />
              <span className="hidden sm:inline">Search…</span>
              <kbd className="ml-auto hidden rounded border px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
            </button>
            <div className="flex items-center gap-1 lg:ml-auto">
              <NotificationsMenu />
              <UserMenu />
            </div>
          </div>
        </header>

        <main
          className={cn(
            'mx-auto w-full flex-1',
            fullBleed ? 'flex max-w-6xl flex-col' : 'max-w-5xl px-4 py-5 pb-28 lg:pb-8',
          )}
        >
          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center py-20">
                <Spinner className="size-6 text-primary" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>

        {/* Mobile bottom navigation */}
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur lg:hidden">
          <div className="mx-auto grid max-w-md grid-cols-5">
            {NAV.filter((n) => n.primary).map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-1 py-2 text-[11px] font-medium text-muted-foreground',
                    isActive && 'text-primary',
                  )
                }
              >
                <n.icon className="size-5" />
                {n.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
