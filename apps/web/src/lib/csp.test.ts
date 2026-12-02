import { describe, expect, it } from 'vitest';
import { buildCsp, createNonce } from './csp';

describe('buildCsp', () => {
  it('allows only nonce scripts in production', () => {
    const csp = buildCsp('abc', false);
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("adds 'unsafe-eval' only in development", () => {
    expect(buildCsp('abc', true)).toContain("'strict-dynamic' 'unsafe-eval'");
  });

  it('creates a fresh nonce each time', () => {
    expect(createNonce()).not.toBe(createNonce());
  });
});
