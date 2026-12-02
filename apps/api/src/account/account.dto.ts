import {
  changeEmailRequestSchema,
  changePasswordRequestSchema,
  deleteAccountRequestSchema,
  updateProfileRequestSchema,
} from '@ember/shared';
import { createZodDto } from '../common/zod.js';

export class UpdateProfileDto extends createZodDto(updateProfileRequestSchema) {}
export class ChangePasswordDto extends createZodDto(changePasswordRequestSchema) {}
export class ChangeEmailDto extends createZodDto(changeEmailRequestSchema) {}
export class DeleteAccountDto extends createZodDto(deleteAccountRequestSchema) {}
