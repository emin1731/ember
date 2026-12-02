import type { INestApplication } from '@nestjs/common';
import { PasswordService } from '../../src/auth/password.service.js';
import { SessionCookie } from '../../src/auth/session-cookie.js';
import { SessionService } from '../../src/auth/session.service.js';
import { UsersRepository, type UserRow } from '../../src/users/users.repository.js';

export const TEST_PASSWORD = 'violet-otter-harbor';

let counter = 0;

/** Creates a user directly in the database (verified unless stated otherwise). */
export async function seedUser(
  app: INestApplication,
  overrides: Partial<{ email: string; emailVerified: boolean; password: string }> = {},
): Promise<UserRow> {
  counter += 1;
  const users = app.get(UsersRepository);
  const user = await users.create({
    email: overrides.email ?? `user${counter}-${Date.now()}@example.test`,
    passwordHash: await app.get(PasswordService).hash(overrides.password ?? TEST_PASSWORD),
    displayName: `User ${counter}`,
    timezone: 'UTC',
  });
  if (overrides.emailVerified === false) return user;
  return users.update(user.id, { emailVerified: true });
}

/** A `Cookie` header value carrying a fresh session for the user. */
export async function sessionCookieFor(app: INestApplication, userId: string): Promise<string> {
  const { token } = await app.get(SessionService).create(userId);
  return `${app.get(SessionCookie).name}=${token}`;
}
