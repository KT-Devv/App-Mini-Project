import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/feedback';
import { sendPasswordReset, signIn, signUp } from './api';

type Mode = 'signin' | 'signup' | 'forgot';

const email = z.email('Enter a valid email address');
const password = z.string().min(8, 'Use at least 8 characters');

const signInSchema = z.object({ email, password: z.string().min(1, 'Enter your password') });
const signUpSchema = z
  .object({
    username: z.string().trim().min(2, 'At least 2 characters').max(32, 'At most 32 characters'),
    email,
    password,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
const forgotSchema = z.object({ email });

function SignInForm({ onForgot }: { onForgot: () => void }) {
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(signInSchema) });
  const onSubmit = handleSubmit(async (v) => {
    try {
      await signIn(v.email, v.password);
    } catch (e) {
      toast.error((e as Error).message);
    }
  });
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" {...register('email')} />
      </Field>
      <Field label="Password" htmlFor="password" error={formState.errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" {...register('password')} />
      </Field>
      <button type="button" onClick={onForgot} className="-mt-2 justify-self-end text-sm text-primary hover:underline">
        Forgot password?
      </button>
      <Button type="submit" size="lg" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <Spinner className="text-current" /> : null} Sign in
      </Button>
    </form>
  );
}

function SignUpForm({ onNeedsConfirm }: { onNeedsConfirm: (email: string) => void }) {
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(signUpSchema) });
  const onSubmit = handleSubmit(async (v) => {
    try {
      const needsConfirm = await signUp(v.email, v.password, v.username);
      if (needsConfirm) onNeedsConfirm(v.email);
    } catch (e) {
      toast.error((e as Error).message);
    }
  });
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <Field label="Username" htmlFor="username" error={formState.errors.username?.message}>
        <Input id="username" autoComplete="nickname" {...register('username')} />
      </Field>
      <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" {...register('email')} />
      </Field>
      <Field label="Password" htmlFor="password" error={formState.errors.password?.message}>
        <Input id="password" type="password" autoComplete="new-password" {...register('password')} />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" error={formState.errors.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" {...register('confirm')} />
      </Field>
      <Button type="submit" size="lg" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <Spinner className="text-current" /> : null} Create account
      </Button>
    </form>
  );
}

function ForgotForm({ onSent }: { onSent: (email: string) => void }) {
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(forgotSchema) });
  const onSubmit = handleSubmit(async (v) => {
    try {
      await sendPasswordReset(v.email);
      onSent(v.email);
    } catch (e) {
      toast.error((e as Error).message);
    }
  });
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" {...register('email')} />
      </Field>
      <Button type="submit" size="lg" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <Spinner className="text-current" /> : null} Send reset link
      </Button>
    </form>
  );
}

const TITLES: Record<Mode, [string, string]> = {
  signin: ['Welcome back', 'Sign in to continue studying.'],
  signup: ['Create your account', 'It takes less than a minute.'],
  forgot: ['Reset your password', "We'll email you a link to choose a new one."],
};

export default function AuthPage() {
  const [params, setParams] = useSearchParams();
  const mode: Mode = params.get('mode') === 'signup' ? 'signup' : params.get('mode') === 'forgot' ? 'forgot' : 'signin';
  const setMode = (m: Mode) => setParams(m === 'signin' ? {} : { mode: m }, { replace: true });
  const [sentTo, setSentTo] = useState<{ email: string; kind: 'confirm' | 'reset' } | null>(null);
  const [title, subtitle] = TITLES[mode];

  return (
    <div className="pt-safe flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-primary/10 via-background to-background px-4 py-10">
      <div className="w-full max-w-sm">
        <Link to="/welcome" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back
        </Link>
        <Card className="p-6">
          {sentTo ? (
            <div className="grid gap-4 text-center">
              <MailCheck className="mx-auto size-10 text-primary" />
              <div>
                <h1 className="text-xl font-semibold">Check your email</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {sentTo.kind === 'confirm'
                    ? `We sent a confirmation link to ${sentTo.email}. Open it, then sign in.`
                    : `If an account exists for ${sentTo.email}, a reset link is on its way.`}
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setSentTo(null);
                  setMode('signin');
                }}
              >
                Back to sign in
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-semibold">{title}</h1>
              <p className="mt-1 mb-6 text-sm text-muted-foreground">{subtitle}</p>
              {mode === 'signin' && <SignInForm onForgot={() => setMode('forgot')} />}
              {mode === 'signup' && <SignUpForm onNeedsConfirm={(email) => setSentTo({ email, kind: 'confirm' })} />}
              {mode === 'forgot' && <ForgotForm onSent={(email) => setSentTo({ email, kind: 'reset' })} />}
              <p className="mt-6 text-center text-sm text-muted-foreground">
                {mode === 'signup' ? 'Already have an account? ' : mode === 'signin' ? 'New to StudySphere? ' : ''}
                <button
                  type="button"
                  onClick={() => setMode(mode === 'signup' || mode === 'forgot' ? 'signin' : 'signup')}
                  className="font-medium text-primary hover:underline"
                >
                  {mode === 'signin' ? 'Create an account' : 'Sign in'}
                </button>
              </p>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
