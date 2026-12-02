import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { SUBJECTS } from '@/lib/utils';
import { useCreateSession } from './api';

const schema = z.object({
  title: z.string().trim().min(3, 'At least 3 characters').max(80, 'At most 80 characters'),
  subject: z.string().min(1, 'Pick a subject'),
  description: z.string().trim().max(500).optional(),
  max_participants: z.coerce.number().int().min(2, 'At least 2').max(100, 'At most 100'),
  when: z.enum(['now', 'later']),
  scheduled_for: z.string().optional(),
}).refine((v) => v.when === 'now' || (v.scheduled_for && new Date(v.scheduled_for).getTime() > Date.now()), {
  path: ['scheduled_for'],
  message: 'Pick a time in the future',
});

export function CreateSessionDialog({ onCreated }: { onCreated?: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const create = useCreateSession();
  const { register, handleSubmit, formState, control, reset } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { title: '', subject: '', description: '', max_participants: 10, when: 'now' as const, scheduled_for: '' },
  });
  const when = useWatch({ control, name: 'when' });

  const onSubmit = handleSubmit(async (v) => {
    try {
      const s = await create.mutateAsync({
        title: v.title,
        subject: v.subject,
        description: v.description,
        max_participants: v.max_participants,
        scheduled_for: v.when === 'later' && v.scheduled_for ? new Date(v.scheduled_for).toISOString() : null,
      });
      toast.success(v.when === 'now' ? 'Session started' : 'Session scheduled');
      reset();
      setOpen(false);
      onCreated?.(s.id);
    } catch (e) {
      toast.error((e as Error).message);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus /> New session</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a study session</DialogTitle>
          <DialogDescription>Start a video session now or schedule one for later.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <Field label="Title" htmlFor="s-title" error={formState.errors.title?.message}>
            <Input id="s-title" placeholder="e.g. Organic chemistry revision" {...register('title')} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Subject" htmlFor="s-subject" error={formState.errors.subject?.message}>
              <NativeSelect id="s-subject" {...register('subject')}>
                <option value="">Select…</option>
                {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Max people" htmlFor="s-max" error={formState.errors.max_participants?.message}>
              <Input id="s-max" type="number" min={2} max={100} {...register('max_participants')} />
            </Field>
          </div>
          <Field label="Description (optional)" htmlFor="s-desc">
            <Textarea id="s-desc" rows={2} {...register('description')} />
          </Field>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">When</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['now', 'later'] as const).map((w) => (
                <label key={w} className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                  <input type="radio" value={w} {...register('when')} className="accent-[var(--primary)]" />
                  {w === 'now' ? 'Start now' : 'Schedule'}
                </label>
              ))}
            </div>
            {when === 'later' ? (
              <Field label="Start time" htmlFor="s-when" error={formState.errors.scheduled_for?.message}>
                <Input id="s-when" type="datetime-local" {...register('scheduled_for')} />
              </Field>
            ) : null}
          </fieldset>
          <DialogFooter>
            <Button type="submit" disabled={formState.isSubmitting}>
              {when === 'now' ? 'Start session' : 'Schedule session'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
