import { Injectable } from '@nestjs/common';
import { todayInTimeZone, toExportedFood, type FoodExportFile } from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { toImportedFood } from '../foods/food.mapper.js';
import { FoodsRepository } from '../foods/foods.repository.js';

/** Food export (spec §7): active foods in the import format, so the file can be imported again. */
@Injectable()
export class ExportService {
  constructor(private readonly foods: FoodsRepository) {}

  async exportFoods(
    user: AuthUser,
    now = new Date(),
  ): Promise<{ filename: string; file: FoodExportFile }> {
    const rows = await this.foods.listActiveFoods(user.id);
    return {
      filename: `ember-foods-${todayInTimeZone(user.timezone, now)}.json`,
      file: {
        version: 1,
        exportedAt: now.toISOString(),
        foods: rows.map((row) => toExportedFood(toImportedFood(row))),
      },
    };
  }
}
