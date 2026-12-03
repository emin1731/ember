'use client';

import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { downloadFile } from '@/lib/api/import-export';
import { errorMessage } from '@/lib/forms';
import { Button, type ButtonProps } from './button';
import { useToast } from './toast';

/** Downloads a file from the API (an export), showing progress and errors. */
export function DownloadButton({
  path,
  children,
  variant = 'secondary',
}: {
  path: string;
  children: string;
  variant?: ButtonProps['variant'];
}) {
  const toast = useToast();
  const download = useMutation({
    mutationFn: () => downloadFile(path),
    onError: (error) =>
      toast.show({ message: `Could not download: ${errorMessage(error)}`, tone: 'error' }),
  });
  return (
    <Button variant={variant} loading={download.isPending} onClick={() => download.mutate()}>
      <Download aria-hidden className="size-4" />
      {children}
    </Button>
  );
}
