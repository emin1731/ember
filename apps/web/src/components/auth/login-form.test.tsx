import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginForm } from './login-form';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

function renderForm(next?: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LoginForm next={next} />
    </QueryClientProvider>,
  );
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  replace.mockReset();
});

describe('LoginForm', () => {
  it('validates before calling the API', async () => {
    const fetchFn = vi.fn();
    vi.stubGlobal('fetch', fetchFn);
    renderForm();
    fill('not-an-email', '');
    expect(await screen.findByText('Enter a valid email address')).toBeTruthy();
    expect(screen.getByText('Enter your password')).toBeTruthy();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('shows the generic error from the API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json(
          {
            type: '/problems/invalid-credentials',
            title: 'Invalid email or password',
            status: 401,
          },
          { status: 401 },
        ),
      ),
    );
    renderForm();
    fill('ann@example.com', 'wrong-password');
    expect((await screen.findByRole('alert')).textContent).toContain('Invalid email or password');
  });

  it('goes to the requested page after logging in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          id: '0193a5c2-0000-7000-8000-000000000001',
          email: 'ann@example.com',
          displayName: 'Ann',
          timezone: 'UTC',
          emailVerified: true,
        }),
      ),
    );
    renderForm('/settings');
    fill('ann@example.com', 'violet-otter-harbor');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/settings'));
  });

  it('sends unverified users to the verify page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          id: '0193a5c2-0000-7000-8000-000000000001',
          email: 'ann@example.com',
          displayName: 'Ann',
          timezone: 'UTC',
          emailVerified: false,
        }),
      ),
    );
    renderForm('/settings');
    fill('ann@example.com', 'violet-otter-harbor');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/verify-pending'));
  });
});
