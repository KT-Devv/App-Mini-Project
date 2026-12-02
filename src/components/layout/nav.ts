import { BookOpen, FolderOpen, Home, MessageSquare, Sparkles, UserRound, Users, Video, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the mobile bottom bar. */
  primary?: boolean;
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, primary: true },
  { to: '/chat', label: 'Chat', icon: MessageSquare, primary: true },
  { to: '/sessions', label: 'Sessions', icon: Video, primary: true },
  { to: '/assistant', label: 'Assistant', icon: Sparkles, primary: true },
  { to: '/resources', label: 'Resources', icon: BookOpen, primary: true },
  { to: '/files', label: 'My files', icon: FolderOpen },
  { to: '/friends', label: 'Friends', icon: Users },
  { to: '/profile', label: 'Profile', icon: UserRound },
];
