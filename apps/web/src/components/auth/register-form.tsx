'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { isValidTimeZone, LIMITS, registerRequestSchema } from '@ember/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { authApi } from '@/lib/api/auth';
import { applyApiError } from '@/lib/forms';

const formSchema = registerRequestSchema.omit({ timezone: true });

/** The browser's timezone; editable later in Settings. */
function browserTimeZone(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return tz && isValidTimeZone(tz) ? tz : 'UTC';
}

export function RegisterForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', password: '', displayName: '' },
  });
  const { errors } = form.formState;

  const register = useMutation({
    mutationFn: authApi.register,
    onSuccess: (_data, variables) => setSentTo(variables.email),
    onError: (error) => applyApiError(error, form.setError, ['email', 'password', 'displayName']),
  });

  if (sentTo) {
    return (
      <Alert tone="success">
        <p className="font-medium">Check your email</p>
        <p className="mt-1">
          We sent a link to <strong>{sentTo}</strong>. Open it to confirm your address, then log in.
          The link expires in 24 hours.
        </p>
      </Alert>
    );
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit((values) =>
        register.mutate({ ...values, timezone: browserTimeZone() }),
      )}
      className="flex flex-col gap-4"
    >
      {errors.root && <Alert tone="error">{errors.root.message}</Alert>}
      <TextField
        label="Name"
        autoComplete="name"
        autoFocus
        error={errors.displayName?.message}
        {...form.register('displayName')}
      />
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...form.register('email')}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${LIMITS.password.minLength} characters. A few unrelated words work well.`}
        error={errors.password?.message}
        {...form.register('password')}
      />
      <p className="text-sm text-ink-muted">
        Ember stores your email, name and the food data you enter. Nothing is shared with anyone.
      </p>
      <Button type="submit" loading={register.isPending} className="w-full">
        Create account
      </Button>
    </form>
  );
}
