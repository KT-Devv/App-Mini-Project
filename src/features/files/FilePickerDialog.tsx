import { FileText, FolderOpen } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { formatBytes } from '@/lib/utils';
import { useMyFiles, type PersonalFile } from './api';

export function FilePickerDialog({
  open,
  onOpenChange,
  onPick,
  accept,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (file: PersonalFile) => void;
  /** Optional filter on MIME type. */
  accept?: (type: string) => boolean;
}) {
  const { data, isLoading } = useMyFiles();
  const files = (data ?? []).filter((f) => !accept || accept(f.file_type));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Choose from My files</DialogTitle>
          <DialogDescription>Files you've saved to your personal library.</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="grid gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : files.length === 0 ? (
          <EmptyState icon={FolderOpen} title="No files yet" description="Upload files on the My files page first." />
        ) : (
          <ul className="grid max-h-[50dvh] gap-1 overflow-y-auto">
            {files.map((f) => (
              <li key={f.id}>
                <button
                  className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-accent"
                  onClick={() => {
                    onPick(f);
                    onOpenChange(false);
                  }}
                >
                  {f.file_type.startsWith('image/') ? (
                    <img src={f.file_url} alt="" className="size-10 rounded-md object-cover" />
                  ) : (
                    <FileText className="size-10 p-2 text-primary" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{f.original_name}</span>
                    <span className="text-xs text-muted-foreground">{formatBytes(f.file_size)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
