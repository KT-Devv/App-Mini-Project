import { Link } from 'react-router';
import { BookOpen, MessageSquare, Sparkles, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';

const FEATURES = [
  { icon: MessageSquare, title: 'Study rooms', text: 'Group chat with file sharing and @mentions.' },
  { icon: Video, title: 'Live sessions', text: 'Video study sessions anyone can join.' },
  { icon: BookOpen, title: 'Resource hub', text: 'Share notes and past papers by subject.' },
  { icon: Sparkles, title: 'AI assistant', text: 'Step-by-step help from Claude, any time.' },
];

export default function WelcomePage() {
  return (
    <div className="pt-safe flex min-h-dvh flex-col bg-gradient-to-b from-primary/10 via-background to-background">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-10 px-6 py-10">
        <div className="text-center">
          <img
            src="/uploads/e6eb7e5b-37be-4300-9bbb-ed1fcef6aa7e.png"
            alt="StudySphere"
            className="mx-auto mb-5 size-20 rounded-2xl shadow-lg"
          />
          <h1 className="text-3xl font-bold tracking-tight">StudySphere</h1>
          <p className="mt-2 text-muted-foreground">Study together, from anywhere.</p>
        </div>
        <ul className="grid gap-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex items-start gap-3 rounded-xl border bg-card p-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <f.icon className="size-5" />
              </div>
              <div>
                <p className="font-medium">{f.title}</p>
                <p className="text-sm text-muted-foreground">{f.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="grid gap-2">
          <Button size="lg" asChild>
            <Link to="/auth?mode=signup">Create an account</Link>
          </Button>
          <Button size="lg" variant="ghost" asChild>
            <Link to="/auth">I already have an account</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
