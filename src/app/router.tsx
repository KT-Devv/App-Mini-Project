import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/features/auth/provider';
import { AppShell } from '@/components/layout/AppShell';
import { Spinner } from '@/components/ui/feedback';

const WelcomePage = lazy(() => import('@/features/auth/WelcomePage'));
const AuthPage = lazy(() => import('@/features/auth/AuthPage'));
const ResetPasswordPage = lazy(() => import('@/features/auth/ResetPasswordPage'));
const HomePage = lazy(() => import('@/features/home/HomePage'));
const ChatPage = lazy(() => import('@/features/chat/ChatPage'));
const JoinRoomPage = lazy(() => import('@/features/chat/JoinRoomPage'));
const SessionsPage = lazy(() => import('@/features/sessions/SessionsPage'));
const LiveSessionPage = lazy(() => import('@/features/sessions/LiveSessionPage'));
const ResourcesPage = lazy(() => import('@/features/resources/ResourcesPage'));
const FilesPage = lazy(() => import('@/features/files/FilesPage'));
const FriendsPage = lazy(() => import('@/features/friends/FriendsPage'));
const AssistantPage = lazy(() => import('@/features/assistant/AssistantPage'));
const ProfilePage = lazy(() => import('@/features/profile/ProfilePage'));
const NotFoundPage = lazy(() => import('@/features/home/NotFoundPage'));

export function FullScreenLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner className="size-8 text-primary" />
    </div>
  );
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<FullScreenLoader />}>{children}</Suspense>;
}

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/welcome" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function PublicOnly() {
  const { user, loading, recovering } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (user && !recovering) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/welcome' ? from : '/'} replace />;
  }
  return (
    <Lazy>
      <Outlet />
    </Lazy>
  );
}

export const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [
      { path: '/welcome', element: <WelcomePage /> },
      { path: '/auth', element: <AuthPage /> },
    ],
  },
  { path: '/reset-password', element: <Lazy><ResetPasswordPage /></Lazy> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/join-room/:inviteCode', element: <Lazy><JoinRoomPage /></Lazy> },
      { path: '/sessions/:sessionId/live', element: <Lazy><LiveSessionPage /></Lazy> },
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/dashboard', element: <Navigate to="/" replace /> },
          { path: '/chat', element: <ChatPage /> },
          { path: '/chat/:roomId', element: <ChatPage /> },
          { path: '/sessions', element: <SessionsPage /> },
          { path: '/resources', element: <ResourcesPage /> },
          { path: '/files', element: <FilesPage /> },
          { path: '/friends', element: <FriendsPage /> },
          { path: '/assistant', element: <AssistantPage /> },
          { path: '/profile', element: <ProfilePage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Lazy><NotFoundPage /></Lazy> },
]);
