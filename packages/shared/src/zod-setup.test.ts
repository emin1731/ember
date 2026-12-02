// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { healthResponseSchema } from './index.js';

describe('zod setup in browsers', () => {
  it('turns off Zod JIT compilation so a strict CSP sees no eval probe', () => {
    expect(z.config().jitless).toBe(true);
    expect(healthResponseSchema.parse({ status: 'ok' })).toEqual({ status: 'ok' });
  });
});
