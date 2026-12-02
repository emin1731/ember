import { describe, expect, it } from 'vitest';
import { updateProfileRequestSchema } from './account.js';
import { loginRequestSchema, registerRequestSchema } from './auth.js';

const valid = {
  email: '  Ann@Example.COM ',
  password: 'correct horse battery',
  displayName: ' Ann ',
  timezone: 'Europe/Berlin',
};

describe('registerRequestSchema', () => {
  it('normalizes email and display name', () => {
    expect(registerRequestSchema.parse(valid)).toEqual({
      ...valid,
      email: 'ann@example.com',
      displayName: 'Ann',
    });
  });

  it('enforces password length and a real timezone', () => {
    const result = registerRequestSchema.safeParse({
      ...valid,
      password: 'short',
      timezone: 'Mars/Base',
    });
    expect(result.success).toBe(false);
    const fields = result.error?.issues.map((i) => i.path.join('.'));
    expect(fields).toEqual(expect.arrayContaining(['password', 'timezone']));
  });

  it('rejects unknown fields', () => {
    expect(registerRequestSchema.safeParse({ ...valid, admin: true }).success).toBe(false);
  });
});

describe('loginRequestSchema', () => {
  it('accepts any non-empty password (no policy hints at login)', () => {
    expect(loginRequestSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });
});

describe('updateProfileRequestSchema', () => {
  it('requires at least one field', () => {
    expect(updateProfileRequestSchema.safeParse({}).success).toBe(false);
    expect(updateProfileRequestSchema.safeParse({ timezone: 'UTC' }).success).toBe(true);
  });
});
