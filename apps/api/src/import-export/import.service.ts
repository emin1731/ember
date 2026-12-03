import { Injectable } from '@nestjs/common';
import {
  importItemName,
  LIMITS,
  parseImportItem,
  type DuplicateStrategy,
  type ImportedFood,
  type ImportFile,
  type ImportPreviewResponse,
  type ImportResult,
} from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { problems } from '../common/problems.js';
import { isUniqueViolation } from '../db/db-errors.js';
import type { DbExecutor } from '../db/db.tokens.js';
import { UnitOfWork } from '../db/unit-of-work.js';
import { foodInUseConflict, riskyChange } from '../foods/food-in-use.js';
import { foodValues, toImportedFood } from '../foods/food.mapper.js';
import { ACTIVE_NAME_INDEX, FoodsRepository } from '../foods/foods.repository.js';

type Duplicate = ImportPreviewResponse['duplicates'][number];

/** The preview, plus what the import needs to write it. */
interface Analysis {
  preview: ImportPreviewResponse;
  newFoods: ImportedFood[];
}

const key = (name: string) => name.toLowerCase();

/**
 * Food import (spec §7). The preview and the import run the same analysis; the import repeats it
 * inside its transaction, so it never trusts an earlier preview.
 */
@Injectable()
export class ImportService {
  constructor(
    private readonly foods: FoodsRepository,
    private readonly uow: UnitOfWork,
  ) {}

  async preview(user: AuthUser, file: ImportFile): Promise<ImportPreviewResponse> {
    return (await this.analyze(user, file, undefined)).preview;
  }

  /**
   * Saves all valid items in one transaction: new foods are created; duplicates are skipped or,
   * with UPDATE, fully replaced unless that would break a recipe (then they count as invalid and
   * stay unchanged). Any failure saves nothing.
   */
  async import(
    user: AuthUser,
    file: ImportFile,
    strategy: DuplicateStrategy,
  ): Promise<ImportResult> {
    try {
      return await this.uow.run(async (tx) => {
        const { preview, newFoods } = await this.analyze(user, file, tx);
        if (preview.limit.exceeded) throw limitExceeded(preview);

        await this.foods.insertMany(
          user.id,
          newFoods.map((food) => foodValues({ kind: 'FOOD', ...food })),
          tx,
        );
        const result: ImportResult = {
          created: newFoods.length,
          updated: 0,
          skipped: 0,
          invalid: preview.invalid.length,
        };
        for (const duplicate of preview.duplicates) {
          if (strategy === 'SKIP') {
            result.skipped++;
          } else if (duplicate.warning) {
            result.invalid++;
          } else {
            const values = foodValues({ kind: 'FOOD', ...duplicate.imported });
            await this.foods.update(user.id, duplicate.existing.id, values, tx);
            result.updated++;
          }
        }
        return result;
      });
    } catch (error) {
      if (isUniqueViolation(error, ACTIVE_NAME_INDEX)) throw problems.duplicateName();
      throw error;
    }
  }

  private async analyze(user: AuthUser, file: ImportFile, db: DbExecutor | undefined) {
    const preview: ImportPreviewResponse = {
      new: [],
      duplicates: [],
      invalid: [],
      limit: { active: 0, max: LIMITS.perUser.activeFoodsMax, adding: 0, exceeded: false },
    };

    // 1. Each item on its own; the first valid occurrence of a name wins within the file.
    const valid: { index: number; food: ImportedFood }[] = [];
    const firstIndex = new Map<string, number>();
    file.foods.forEach((item, index) => {
      const parsed = parseImportItem(item);
      if (!parsed.success) {
        preview.invalid.push({ index, name: importItemName(item), reasons: parsed.reasons });
        return;
      }
      const earlier = firstIndex.get(key(parsed.food.name));
      if (earlier !== undefined) {
        preview.invalid.push({
          index,
          name: parsed.food.name,
          reasons: [{ field: 'name', message: `Same name as item ${earlier + 1} in this file` }],
        });
        return;
      }
      firstIndex.set(key(parsed.food.name), index);
      valid.push({ index, food: parsed.food });
    });

    // 2. Names already in the library (active foods and recipes, case-insensitive).
    const existing = new Map(
      (await this.foods.findActiveByLowerNames(user.id, [...firstIndex.keys()], db)).map((row) => [
        key(row.name),
        row,
      ]),
    );
    const matchedFoods = valid.flatMap(({ food }) => {
      const row = existing.get(key(food.name));
      return row?.kind === 'FOOD' ? [row.id] : [];
    });
    const usage = await this.foods.recipesUsingAny(user.id, matchedFoods, db);

    const newFoods: ImportedFood[] = [];
    for (const { index, food } of valid) {
      const row = existing.get(key(food.name));
      if (!row) {
        preview.new.push({ index, food });
        newFoods.push(food);
      } else if (row.kind === 'RECIPE') {
        preview.invalid.push({
          index,
          name: food.name,
          reasons: [{ field: 'name', message: 'The name is used by a recipe' }],
        });
      } else {
        const current = toImportedFood(row);
        const duplicate: Duplicate = {
          index,
          existing: { id: row.id, ...current },
          imported: food,
          warning: foodInUseConflict(riskyChange(current, food), usage.get(row.id) ?? []),
        };
        preview.duplicates.push(duplicate);
      }
    }
    preview.invalid.sort((a, b) => a.index - b.index);

    // 3. The limit on active foods and recipes counts only what the import would add.
    const active = await this.foods.countActive(user.id, db);
    preview.limit = {
      active,
      max: LIMITS.perUser.activeFoodsMax,
      adding: newFoods.length,
      exceeded: active + newFoods.length > LIMITS.perUser.activeFoodsMax,
    };
    return { preview, newFoods } satisfies Analysis;
  }
}

function limitExceeded({ limit }: ImportPreviewResponse) {
  const fmt = (n: number) => n.toLocaleString('en-US');
  return problems.limitReached(
    `This import would add ${fmt(limit.adding)} foods to your ${fmt(limit.active)}. You can have up to ${fmt(limit.max)} active foods and recipes.`,
  );
}
