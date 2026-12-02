import { afterEach, describe, expect, it } from 'vitest';
import { RateLimitStore } from './rate-limit.store.js';

const store = new RateLimitStore();
afterEach(() => store.reset());

describe('RateLimitStore', () => {
  it('allows up to the limit within a window', () => {
    expect(store.hit('k', 2, 1_000, 0).allowed).toBe(true);
    expect(store.hit('k', 2, 1_000, 10).allowed).toBe(true);
    expect(store.hit('k', 2, 1_000, 20)).toEqual({ allowed: false, retryAfterMs: 980 });
  });

  it('starts a new window once the old one ends', () => {
    store.hit('k', 1, 1_000, 0);
    expect(store.hit('k', 1, 1_000, 500).allowed).toBe(false);
    expect(store.hit('k', 1, 1_000, 1_000).allowed).toBe(true);
  });

  it('counts keys separately', () => {
    store.hit('a', 1, 1_000, 0);
    expect(store.hit('b', 1, 1_000, 0).allowed).toBe(true);
  });

  it('cleans up its sweeper', () => {
    store.onModuleDestroy();
  });
});
