import { describe, expect, it } from 'vitest';
import { PasswordService } from './password.service.js';

const service = new PasswordService();

describe('PasswordService', () => {
  it('hashes with argon2id and verifies', async () => {
    const hash = await service.hash('correct horse battery');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    await expect(service.verify(hash, 'correct horse battery')).resolves.toBe(true);
    await expect(service.verify(hash, 'wrong horse battery')).resolves.toBe(false);
  });

  it('accepts long passwords without truncation', async () => {
    const long = 'a'.repeat(100);
    const hash = await service.hash(long);
    await expect(service.verify(hash, 'a'.repeat(99))).resolves.toBe(false);
  });

  it('fails, but still does the work, when there is no stored hash', async () => {
    await expect(service.verify(undefined, 'ember-dummy-password-for-timing')).resolves.toBe(false);
  });

  it('rejects common passwords case-insensitively', () => {
    expect(service.policyErrors('1234567890', 'a@b.co')).toHaveLength(1);
    expect(service.policyErrors('QwertyUiop', 'a@b.co')).toHaveLength(1);
    expect(service.policyErrors('violet-otter-harbor', 'a@b.co')).toEqual([]);
  });

  it('rejects the account email as password', () => {
    expect(service.policyErrors('Ann@Example.com', 'ann@example.com')).toEqual([
      'Your password must not be your email address',
    ]);
  });
});
