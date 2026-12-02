'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { currentPasswordSchema, LIMITS, newPasswordSchema } from '@ember/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { accountApi } from '@/lib/api/auth';
import { applyApiError } from '@/lib/forms';

const formSchema = z
  .object({
    currentPassword: currentPasswordSchema,
    newPassword: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match',
  });

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

export function ChangePasswordForm() {
  const form = useForm({ resolver: zodResolver(formSchema), defaultValues: EMPTY });
  const { errors } = form.formState;

  const change = useMutation({
    mutationFn: accountApi.changePassword,
    onSuccess: () => form.reset(EMPTY),
    onError: (error) => applyApiError(error, form.setError, ['currentPassword', 'newPassword']),
  });

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit(({ currentPassword, newPassword }) =>
        change.mutate({ currentPassword, newPassword }),
      )}
      className="flex flex-col gap-4"
    >
      {change.isSuccess && (
        <Alert tone="success">Password changed. Your other devices have been logged out.</Alert>
      )}
      {errors.root && <Alert tone="error">{errors.root.message}</Alert>}
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...form.register('currentPassword')}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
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
      <div>
        <Button type="submit" loading={change.isPending}>
          Change password
        </Button>
      </div>
    </form>
  );
}
