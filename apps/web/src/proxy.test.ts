import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

const request = (path: string, cookie?: string) =>
  new NextRequest(`http://web:3000${path}`, { headers: cookie ? { cookie } : {} });

describe('proxy', () => {
  it('sends app pages without a session cookie to login, keeping the target', () => {
    const res = proxy(request('/settings?tab=profile'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      'http://web:3000/login?next=%2Fsettings%3Ftab%3Dprofile',
    );
  });

  it('lets public pages through without a session', () => {
    const res = proxy(request('/login'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toMatch(/'nonce-/);
  });

  it('lets app pages through with either session cookie name', () => {
    expect(proxy(request('/', 'ember_session=abc')).status).toBe(200);
    expect(proxy(request('/foods', '__Host-ember_session=abc')).status).toBe(200);
  });

  it('requires a session for the verify-pending page', () => {
    expect(proxy(request('/verify-pending')).status).toBe(307);
  });
});
