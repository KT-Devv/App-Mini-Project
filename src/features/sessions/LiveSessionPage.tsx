import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, ExternalLink, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, Spinner } from '@/components/ui/feedback';
import { useUser } from '@/features/auth/provider';
import { useMyProfile } from '@/features/profile/api';
import { displayName } from '@/lib/utils';
import { useSession } from './api';

const JITSI_DOMAIN = 'meet.jit.si';

interface JitsiApi {
  dispose(): void;
  addListener(event: string, fn: () => void): void;
}
declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, options: Record<string, unknown>) => JitsiApi;
  }
}

function loadJitsi() {
  if (window.JitsiMeetExternalAPI) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://${JITSI_DOMAIN}/external_api.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load the video service.'));
    document.head.appendChild(script);
  });
}

export default function LiveSessionPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const user = useUser();
  const { data: profile } = useMyProfile();
  const { data: session, isLoading } = useSession(sessionId);
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const roomName = `StudySphere-${sessionId}`;
  const name = displayName(profile ?? { email: user.email });

  useEffect(() => {
    if (!session?.is_active || !container.current) return;
    let api: JitsiApi | null = null;
    let cancelled = false;
    loadJitsi()
      .then(() => {
        if (cancelled || !container.current || !window.JitsiMeetExternalAPI) return;
        api = new window.JitsiMeetExternalAPI(JITSI_DOMAIN, {
          roomName,
          parentNode: container.current,
          width: '100%',
          height: '100%',
          userInfo: { displayName: name },
          configOverwrite: { prejoinPageEnabled: false, disableInviteFunctions: true, subject: session.title },
          interfaceConfigOverwrite: { SHOW_JITSI_WATERMARK: false },
        });
        api.addListener('readyToClose', () => navigate('/sessions'));
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      cancelled = true;
      api?.dispose();
    };
    // Only re-create the call when the session itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, session?.is_active]);

  if (isLoading) return <div className="flex min-h-dvh items-center justify-center"><Spinner /></div>;

  if (!session || !session.is_active) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-4">
        <EmptyState
          icon={Video}
          title={session ? 'This session has ended' : 'Session not found'}
          action={<Button asChild variant="outline"><Link to="/sessions">Back to sessions</Link></Button>}
          className="bg-card"
        />
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col bg-black">
      <header className="pt-safe flex items-center gap-2 bg-background px-2 py-2">
        <Button variant="ghost" size="icon" onClick={() => navigate('/sessions')} aria-label="Leave session">
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold">{session.title}</h1>
          <p className="truncate text-xs text-muted-foreground">{session.subject}</p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <a href={`https://${JITSI_DOMAIN}/${roomName}`} target="_blank" rel="noreferrer">
            <ExternalLink /> Open in Jitsi
          </a>
        </Button>
      </header>
      {error ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-white/80">
          <p>{error} Use “Open in Jitsi” to join in a browser tab.</p>
        </div>
      ) : (
        <div ref={container} className="flex-1" />
      )}
    </div>
  );
}
