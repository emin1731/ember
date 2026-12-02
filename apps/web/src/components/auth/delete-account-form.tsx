'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { deleteAccountRequestSchema } from '@ember/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { accountApi } from '@/lib/api/auth';
import { applyApiError } from '@/lib/forms';

/** Permanently deletes the account after asking for the password. */
export function DeleteAccountForm() {
  const form = useForm({
    resolver: zodResolver(deleteAccountRequestSchema),
    defaultValues: { password: '' },
  });
  const { errors } = form.formState;

  const remove = useMutation({
    mutationFn: accountApi.deleteAccount,
    // Full page load on purpose: nothing of the deleted account stays cached.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSuccess: () => window.location.assign('/login?notice=deleted'),
    onError: (error) => applyApiError(error, form.setError, ['password']),
  });

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit((values) => remove.mutate(values))}
      className="flex flex-col gap-4"
    >
      <p className="text-sm text-ink-muted">
        This permanently deletes your account, foods, recipes, log and goals. It cannot be undone.
      </p>
      {errors.root && <Alert tone="error">{errors.root.message}</Alert>}
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register('password')}
      />
      <Button type="submit" variant="danger" loading={remove.isPending}>
        Delete my account
      </Button>
    </form>
  );
}
