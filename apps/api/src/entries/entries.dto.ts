import {
  copyEntriesRequestSchema,
  createEntryRequestSchema,
  quickEntryRequestSchema,
  updateEntryRequestSchema,
} from '@ember/shared';
import { createZodDto } from '../common/zod.js';

export class CreateEntryDto extends createZodDto(createEntryRequestSchema) {}
export class QuickEntryDto extends createZodDto(quickEntryRequestSchema) {}
export class UpdateEntryDto extends createZodDto(updateEntryRequestSchema) {}
export class CopyEntriesDto extends createZodDto(copyEntriesRequestSchema) {}
