'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LIMITS, newPasswordSchema, PROBLEM_TYPES } from '@ember/shared';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { TextLink } from '@/components/ui/text-link';
import { authApi } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { applyApiError } from '@/lib/forms';

const formSchema = z
  .object({ newPassword: newPasswordSchema, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match',
  });

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const { errors } = form.formState;

  const reset = useMutation({
    mutationFn: (newPassword: string) => authApi.resetPassword({ token, newPassword }),
    onSuccess: () => router.replace('/login?notice=reset'),
    onError: (error) => applyApiError(error, form.setError, ['newPassword']),
  });

  const linkExpired =
    reset.error instanceof ApiError && reset.error.type === PROBLEM_TYPES.invalidToken;

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit((values) => reset.mutate(values.newPassword))}
      className="flex flex-col gap-4"
    >
      {linkExpired ? (
        <Alert tone="error">
          This link is invalid or has expired.{' '}
          <TextLink href="/forgot-password">Request a new one</TextLink>.
        </Alert>
      ) : (
        errors.root && <Alert tone="error">{errors.root.message}</Alert>
      )}
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        autoFocus
        hint={`At least ${LIMITS.password.minLength} characters.`}
        error={errors.newPassword?.message}
        {...form.register('newPassword')}
      />
      <TextField
        label="Repeat new password"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...form.register('confirmPassword')}
      />
      <Button type="submit" loading={reset.isPending} className="w-full">
        Set new password
      </Button>
      <p className="text-sm text-ink-muted">This logs you out on all your devices.</p>
    </form>
  );
}
