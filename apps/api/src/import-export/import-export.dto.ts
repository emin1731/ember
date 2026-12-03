import { importQuerySchema } from '@ember/shared';
import { createZodDto } from '../common/zod.js';

export class ImportQueryDto extends createZodDto(importQuerySchema) {}
