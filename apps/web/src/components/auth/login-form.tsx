'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { loginRequestSchema } from '@ember/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { authApi } from '@/lib/api/auth';
import { meQuery } from '@/lib/api/queries';
import { applyApiError } from '@/lib/forms';
import { safeNext } from '@/lib/routes';

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useForm({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors } = form.formState;

  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: (me) => {
      queryClient.setQueryData(meQuery.queryKey, me);
      router.replace(me.emailVerified ? safeNext(next) : '/verify-pending');
    },
    onError: (error) => applyApiError(error, form.setError, ['email', 'password']),
  });

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit((values) => login.mutate(values))}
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
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register('password')}
      />
      <Button type="submit" loading={login.isPending} className="mt-2 w-full">
        Log in
      </Button>
    </form>
  );
}
