import { describe, expect, it } from 'vitest';
import { isPublicPath, loginUrl, safeNext } from './routes';

describe('safeNext', () => {
  it('allows same-site paths', () => {
    expect(safeNext('/day/2026-12-02')).toBe('/day/2026-12-02');
    expect(safeNext('/foods?q=egg')).toBe('/foods?q=egg');
  });

  it('refuses anything that could leave the site', () => {
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext('javascript:alert(1)')).toBe('/');
    expect(safeNext(undefined)).toBe('/');
  });
});

describe('isPublicPath', () => {
  it('knows the auth pages', () => {
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/reset-password')).toBe(true);
    expect(isPublicPath('/loginx')).toBe(false);
  });

  it('treats /verify-pending and app pages as needing a session', () => {
    expect(isPublicPath('/verify-pending')).toBe(false);
    expect(isPublicPath('/')).toBe(false);
    expect(isPublicPath('/settings')).toBe(false);
  });
});

describe('loginUrl', () => {
  it('keeps where the user was going', () => {
    expect(loginUrl('/settings')).toBe('/login?next=%2Fsettings');
    expect(loginUrl('/')).toBe('/login');
  });
});
