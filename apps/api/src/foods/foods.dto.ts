import { foodListQuerySchema, foodRecentQuerySchema } from '@ember/shared';
import { createZodDto } from '../common/zod.js';

export class FoodListQueryDto extends createZodDto(foodListQuerySchema) {}
export class FoodRecentQueryDto extends createZodDto(foodRecentQuerySchema) {}
