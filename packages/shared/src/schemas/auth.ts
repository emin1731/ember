import '../zod-setup.js';
import { z } from 'zod';
import { isValidTimeZone } from '../dates.js';
import { LIMITS } from '../limits.js';

/** Trimmed and lowercased before validation, so `Ann@Example.com ` and `ann@example.com` match. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(LIMITS.email.maxLength, 'Email is too long')
  .pipe(z.email('Enter a valid email address'));

/** Length only; the API also rejects common passwords and the account's own email. */
export const newPasswordSchema = z
  .string()
  .min(LIMITS.password.minLength, `Use at least ${LIMITS.password.minLength} characters`)
  .max(LIMITS.password.maxLength, `Use at most ${LIMITS.password.maxLength} characters`);

/** An existing password being checked (login, confirmations): never reveal the policy here. */
export const currentPasswordSchema = z
  .string()
  .min(1, 'Enter your password')
  .max(LIMITS.password.maxLength, 'Incorrect password');

export const displayNameSchema = z
  .string()
  .trim()
  .min(LIMITS.displayName.minLength, 'Enter a name')
  .max(LIMITS.displayName.maxLength, `Use at most ${LIMITS.displayName.maxLength} characters`);

export const timezoneSchema = z.string().refine(isValidTimeZone, 'Choose a valid timezone');

/** Verification, reset and email-change tokens: 32 random bytes, base64url. */
export const authTokenSchema = z
  .string()
  .min(16, 'Invalid link')
  .max(128, 'Invalid link')
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid link');

export const registerRequestSchema = z.strictObject({
  email: emailSchema,
  password: newPasswordSchema,
  displayName: displayNameSchema,
  timezone: timezoneSchema,
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

/**
 * `POST /api/auth/register` (always `202`, whether or not the email is taken). Without email
 * verification the new account can log in right away.
 */
export const registerResponseSchema = z.object({ verificationRequired: z.boolean() });
export type RegisterResponse = z.infer<typeof registerResponseSchema>;

export const loginRequestSchema = z.strictObject({
  email: emailSchema,
  password: currentPasswordSchema,
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const tokenRequestSchema = z.strictObject({ token: authTokenSchema });
export type TokenRequest = z.infer<typeof tokenRequestSchema>;

export const forgotPasswordRequestSchema = z.strictObject({ email: emailSchema });
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

export const resetPasswordRequestSchema = z.strictObject({
  token: authTokenSchema,
  newPassword: newPasswordSchema,
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

/** `GET /api/auth/me` and the login response. */
export const meResponseSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  timezone: z.string(),
  emailVerified: z.boolean(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
