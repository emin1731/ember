'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  isValidTimeZone,
  LIMITS,
  registerRequestSchema,
  type MeResponse,
  type RegisterRequest,
} from '@ember/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { TextLink } from '@/components/ui/text-link';
import { authApi } from '@/lib/api/auth';
import { meQuery } from '@/lib/api/queries';
import { applyApiError } from '@/lib/forms';

const formSchema = registerRequestSchema.omit({ timezone: true });

/** The browser's timezone; editable later in Settings. */
function browserTimeZone(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return tz && isValidTimeZone(tz) ? tz : 'UTC';
}

type Outcome =
  | { kind: 'check-email'; email: string }
  | { kind: 'logged-in'; me: MeResponse }
  | { kind: 'login-failed' };

export function RegisterForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', password: '', displayName: '' },
  });
  const { errors } = form.formState;

  /**
   * Without email verification the new account can be used at once, so the user is logged in
   * with the details they just entered. If that fails (the email already had an account with
   * another password), they are pointed to login, which reveals nothing registration doesn't.
   */
  const register = useMutation({
    mutationFn: async (request: RegisterRequest): Promise<Outcome> => {
      const { verificationRequired } = await authApi.register(request);
      if (verificationRequired) return { kind: 'check-email', email: request.email };
      try {
        const me = await authApi.login({ email: request.email, password: request.password });
        return { kind: 'logged-in', me };
      } catch {
        return { kind: 'login-failed' };
      }
    },
    onSuccess: (result) => {
      if (result.kind === 'logged-in') {
        queryClient.setQueryData(meQuery.queryKey, result.me);
        router.replace('/');
      } else {
        setOutcome(result);
      }
    },
    onError: (error) => applyApiError(error, form.setError, ['email', 'password', 'displayName']),
  });

  if (outcome?.kind === 'login-failed') {
    return (
      <Alert tone="info">
        <p>
          We couldn’t log you in. If you already have an account with this email,{' '}
          <TextLink href="/login">log in</TextLink> or{' '}
          <TextLink href="/forgot-password">reset your password</TextLink>.
        </p>
      </Alert>
    );
  }

  if (outcome?.kind === 'check-email') {
    return (
      <Alert tone="success">
        <p className="font-medium">Check your email</p>
        <p className="mt-1">
          We sent a link to <strong>{outcome.email}</strong>. Open it to confirm your address, then
          log in. The link expires in 24 hours.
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
