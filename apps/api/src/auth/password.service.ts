import { readFileSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { problems } from '../common/problems.js';

/** argon2id (the library default) with OWASP's minimum parameters: 19 MiB, 2 iterations, 1 lane. */
const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

const COMMON_PASSWORDS: ReadonlySet<string> = new Set(
  readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.length > 0 && !line.startsWith('#')),
);

@Injectable()
export class PasswordService {
  /** Verified against when the email is unknown, so login takes the same time either way. */
  private readonly dummyHash = hash('ember-dummy-password-for-timing', ARGON2_OPTIONS);

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  /** Always runs one argon2 verification, even when there is no stored hash. */
  async verify(storedHash: string | undefined, password: string): Promise<boolean> {
    try {
      const ok = await verify(storedHash ?? (await this.dummyHash), password);
      return ok && storedHash !== undefined;
    } catch {
      return false;
    }
  }

  /**
   * Rules beyond length (spec §4.1): not a common password and not the account's email.
   * Returns user-facing messages; empty when the password is acceptable.
   */
  policyErrors(password: string, email: string): string[] {
    const errors: string[] = [];
    const normalized = password.toLowerCase();
    if (COMMON_PASSWORDS.has(normalized)) {
      errors.push('This password is too common. Choose a less predictable one');
    }
    if (normalized.trim() === email.trim().toLowerCase()) {
      errors.push('Your password must not be your email address');
    }
    return errors;
  }

  /** Throws a validation problem on `field` when the password breaks the policy. */
  assertPolicy(password: string, email: string, field: string): void {
    const errors = this.policyErrors(password, email);
    if (errors.length > 0) {
      throw problems.validation(errors.map((message) => ({ field, message })));
    }
  }
}
