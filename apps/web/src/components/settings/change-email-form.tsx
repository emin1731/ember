'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { changeEmailRequestSchema, type MeResponse } from '@ember/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { accountApi } from '@/lib/api/auth';
import { applyApiError } from '@/lib/forms';

export function ChangeEmailForm({ me }: { me: MeResponse }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(changeEmailRequestSchema),
    defaultValues: { newEmail: '', password: '' },
  });
  const { errors } = form.formState;

  const change = useMutation({
    mutationFn: accountApi.changeEmail,
    onSuccess: (_data, variables) => {
      setSentTo(variables.newEmail);
      form.reset();
    },
    onError: (error) => applyApiError(error, form.setError, ['newEmail', 'password']),
  });

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit((values) => change.mutate(values))}
      className="flex flex-col gap-4"
    >
      <p className="text-sm">
        Current email: <strong>{me.email}</strong>
      </p>
      {sentTo && (
        <Alert tone="success">
          We sent a confirmation link to <strong>{sentTo}</strong>. Your email changes once you open
          it (within 24 hours).
        </Alert>
      )}
      {errors.root && <Alert tone="error">{errors.root.message}</Alert>}
      <TextField
        label="New email"
        type="email"
        autoComplete="email"
        error={errors.newEmail?.message}
        {...form.register('newEmail')}
      />
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register('password')}
      />
      <div>
        <Button type="submit" loading={change.isPending}>
          Change email
        </Button>
      </div>
    </form>
  );
}
