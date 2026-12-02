'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordRequestSchema } from '@ember/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { authApi } from '@/lib/api/auth';
import { applyApiError } from '@/lib/forms';

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(forgotPasswordRequestSchema),
    defaultValues: { email: '' },
  });
  const { errors } = form.formState;

  const request = useMutation({
    mutationFn: authApi.forgotPassword,
    onSuccess: (_data, variables) => setSentTo(variables.email),
    onError: (error) => applyApiError(error, form.setError, ['email']),
  });

  if (sentTo) {
    return (
      <Alert tone="success">
        If an account exists for <strong>{sentTo}</strong>, we have sent it a link to choose a new
        password. The link expires in 1 hour.
      </Alert>
    );
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit((values) => request.mutate(values))}
      className="flex flex-col gap-4"
    >
      {errors.root && <Alert tone="error">{errors.root.message}</Alert>}
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        autoFocus
        error={errors.email?.message}
        {...form.register('email')}
      />
      <Button type="submit" loading={request.isPending} className="w-full">
        Send reset link
      </Button>
    </form>
  );
}
