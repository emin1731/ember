import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api/client';
import { applyApiError, errorMessage } from './forms';

describe('applyApiError', () => {
  it('puts field errors on their inputs', () => {
    const setError = vi.fn();
    applyApiError(
      new ApiError({
        type: '/problems/validation',
        title: 'Invalid request',
        status: 400,
        errors: [{ field: 'password', message: 'Too common' }],
      }),
      setError,
      ['email', 'password'],
    );
    expect(setError).toHaveBeenCalledWith('password', { message: 'Too common' });
    expect(setError).toHaveBeenCalledTimes(1);
  });

  it('shows other errors on the form', () => {
    const setError = vi.fn();
    applyApiError(
      new ApiError({
        type: '/problems/invalid-credentials',
        title: 'Invalid email or password',
        status: 401,
      }),
      setError,
      ['email'],
    );
    expect(setError).toHaveBeenCalledWith('root', { message: 'Invalid email or password' });
  });
});

describe('errorMessage', () => {
  it('explains rate limits, network and server errors', () => {
    expect(
      errorMessage(
        new ApiError({
          type: '/problems/rate-limited',
          title: 'Too many requests',
          status: 429,
          detail: 'Try again in 60 seconds',
        }),
      ),
    ).toBe('Too many attempts. Try again in 60 seconds');
    expect(
      errorMessage(new ApiError({ type: 'about:blank', title: 'Network error', status: 0 })),
    ).toMatch(/connection/);
    expect(
      errorMessage(new ApiError({ type: '/problems/internal', title: 'x', status: 500 })),
    ).toMatch(/our side/);
  });
});
