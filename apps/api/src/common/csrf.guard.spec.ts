import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../config/app-config.js';
import { CsrfGuard } from './csrf.guard.js';
import { ProblemException } from './problems.js';

const config = { get: () => 'https://ember.example.com' } as unknown as AppConfig;
const guard = new CsrfGuard(config);

function contextFor(method: string, headers: Record<string, string>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ method, headers }) }),
  } as unknown as ExecutionContext;
}

describe('CsrfGuard', () => {
  it('compares Origin with the configured APP_BASE_URL', () => {
    const headers = { 'x-requested-with': 'ember', origin: 'https://ember.example.com' };
    expect(guard.canActivate(contextFor('PATCH', headers))).toBe(true);
    expect(() =>
      guard.canActivate(contextFor('DELETE', { ...headers, origin: 'http://ember.example.com' })),
    ).toThrow(ProblemException);
  });
});
