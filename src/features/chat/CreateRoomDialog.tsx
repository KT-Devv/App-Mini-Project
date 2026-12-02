import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { useCreateRoom } from './api';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(60, 'At most 60 characters'),
  description: z.string().trim().max(200, 'At most 200 characters').optional(),
});

export function CreateRoomDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const create = useCreateRoom();
  const { register, handleSubmit, formState, reset } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (v) => {
    try {
      const room = await create.mutateAsync(v);
      toast.success(`#${room.name} created`);
      reset();
      setOpen(false);
      navigate(`/chat/${room.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm">
            <Plus /> New room
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a study room</DialogTitle>
          <DialogDescription>A group chat for a course, project or study group.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <Field label="Room name" htmlFor="room-name" error={formState.errors.name?.message}>
            <Input id="room-name" placeholder="e.g. Calculus II" {...register('name')} />
          </Field>
          <Field label="Description (optional)" htmlFor="room-desc" error={formState.errors.description?.message}>
            <Textarea id="room-desc" rows={3} placeholder="What's this room for?" {...register('description')} />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={formState.isSubmitting}>
              Create room
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
