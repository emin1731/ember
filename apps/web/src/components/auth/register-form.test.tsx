import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { meQuery } from '@/lib/api/queries';
import { RegisterForm } from './register-form';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const me = {
  id: '0193a5c2-0000-7000-8000-000000000001',
  email: 'ann@example.com',
  displayName: 'Ann',
  timezone: 'UTC',
  emailVerified: true,
};
const invalidCredentials = () =>
  Response.json(
    { type: '/problems/invalid-credentials', title: 'Invalid email or password', status: 401 },
    { status: 401 },
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  replace.mockReset();
});

function setup(verificationRequired: boolean, login: () => Response = () => Response.json(me)) {
  const fetchFn = vi.fn((url: string) =>
    Promise.resolve(
      url === '/api/auth/register'
        ? Response.json({ verificationRequired }, { status: 202 })
        : login(),
    ),
  );
  vi.stubGlobal('fetch', fetchFn);
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <RegisterForm />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ann' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ann@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'quiet-lantern-meadow' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  return { fetchFn, queryClient };
}

describe('RegisterForm', () => {
  it('asks the user to check their email when verification is required', async () => {
    const { fetchFn } = setup(true);
    expect(await screen.findByText('Check your email')).toBeTruthy();
    expect(screen.getByText('ann@example.com')).toBeTruthy();
    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual(['/api/auth/register']);
    expect(replace).not.toHaveBeenCalled();
  });

  it('logs the new account in and opens the app when verification is off', async () => {
    const { fetchFn, queryClient } = setup(false);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([
      '/api/auth/register',
      '/api/auth/login',
    ]);
    expect(queryClient.getQueryData(meQuery.queryKey)).toEqual(me);
  });

  it('points to login when the email already had an account with another password', async () => {
    setup(false, invalidCredentials);
    expect(await screen.findByText(/We couldn’t log you in/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'log in' }).getAttribute('href')).toBe('/login');
    expect(replace).not.toHaveBeenCalled();
  });
});
