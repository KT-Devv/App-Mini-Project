import { useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/feedback';
import { FullScreenLoader } from '@/app/router';
import { useAuth } from './provider';
import { updatePassword } from './api';

const schema = z
  .object({ password: z.string().min(8, 'Use at least 8 characters'), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export default function ResetPasswordPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema) });

  if (loading) return <FullScreenLoader />;

  const onSubmit = handleSubmit(async (v) => {
    try {
      await updatePassword(v.password);
      toast.success('Password updated');
      navigate('/', { replace: true });
    } catch (e) {
      toast.error((e as Error).message);
    }
  });

  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <Card className="w-full max-w-sm p-6">
        <h1 className="text-xl font-semibold">Choose a new password</h1>
        {user ? (
          <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
            <Field label="New password" htmlFor="password" error={formState.errors.password?.message}>
              <Input id="password" type="password" autoComplete="new-password" {...register('password')} />
            </Field>
            <Field label="Confirm password" htmlFor="confirm" error={formState.errors.confirm?.message}>
              <Input id="confirm" type="password" autoComplete="new-password" {...register('confirm')} />
            </Field>
            <Button type="submit" disabled={formState.isSubmitting}>
              {formState.isSubmitting ? <Spinner className="text-current" /> : null} Update password
            </Button>
          </form>
        ) : (
          <div className="mt-3 grid gap-4 text-sm text-muted-foreground">
            <p>This reset link is invalid or has expired. Request a new one from the sign-in page.</p>
            <Button variant="outline" onClick={() => navigate('/auth?mode=forgot')}>
              Request a new link
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
