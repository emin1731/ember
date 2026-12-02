import { currentGoalQuerySchema, goalRequestSchema } from '@ember/shared';
import { createZodDto } from '../common/zod.js';

export class GoalRequestDto extends createZodDto(goalRequestSchema) {}
export class CurrentGoalQueryDto extends createZodDto(currentGoalQuerySchema) {}
