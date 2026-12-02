import { foodListQuerySchema, foodRecentQuerySchema, foodRequestSchema } from '@ember/shared';
import { createZodDto } from '../common/zod.js';

export class FoodRequestDto extends createZodDto(foodRequestSchema) {}
export class FoodListQueryDto extends createZodDto(foodListQuerySchema) {}
export class FoodRecentQueryDto extends createZodDto(foodRecentQuerySchema) {}
