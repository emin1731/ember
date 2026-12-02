import '../zod-setup.js';
import { z } from 'zod';
import {
  currentPasswordSchema,
  displayNameSchema,
  emailSchema,
  newPasswordSchema,
  timezoneSchema,
} from './auth.js';

export const updateProfileRequestSchema = z
  .strictObject({
    displayName: displayNameSchema.optional(),
    timezone: timezoneSchema.optional(),
  })
  .refine((v) => v.displayName !== undefined || v.timezone !== undefined, {
    message: 'Nothing to update',
  });
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;

export const changePasswordRequestSchema = z.strictObject({
  currentPassword: currentPasswordSchema,
  newPassword: newPasswordSchema,
});
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export const changeEmailRequestSchema = z.strictObject({
  newEmail: emailSchema,
  password: currentPasswordSchema,
});
export type ChangeEmailRequest = z.infer<typeof changeEmailRequestSchema>;

export const deleteAccountRequestSchema = z.strictObject({
  password: currentPasswordSchema,
});
export type DeleteAccountRequest = z.infer<typeof deleteAccountRequestSchema>;
