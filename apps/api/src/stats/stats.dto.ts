import { statsQuerySchema } from '@ember/shared';
import { createZodDto } from '../common/zod.js';

export class StatsQueryDto extends createZodDto(statsQuerySchema) {}
