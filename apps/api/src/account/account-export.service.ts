import { Injectable } from '@nestjs/common';
import { todayInTimeZone, type AccountExport } from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { problems } from '../common/problems.js';
import { EntriesRepository, type EntryRow } from '../entries/entries.repository.js';
import { FoodsRepository, type FoodRow, type IngredientRow } from '../foods/foods.repository.js';
import { GoalsRepository } from '../goals/goals.repository.js';
import { UsersRepository } from '../users/users.repository.js';

const num = (value: string | null): number | null => (value === null ? null : Number(value));
const iso = (value: Date | null): string | null => value?.toISOString() ?? null;

function food(row: FoodRow): AccountExport['foods'][number] {
  return {
    id: row.id,
    name: row.name,
    note: row.note,
    baseUnit: row.baseUnit,
    per100: {
      calories: Number(row.calories100),
      protein: Number(row.protein100),
      carbs: Number(row.carbs100),
      fat: Number(row.fat100),
    },
    pieceSize: num(row.pieceSize),
    pieceLabel: row.pieceLabel,
    defaultUnit: row.defaultUnit as 'g' | 'ml' | 'piece',
    archivedAt: iso(row.archivedAt),
    lastUsedAt: iso(row.lastUsedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function recipe(row: FoodRow, lines: IngredientRow[]): AccountExport['recipes'][number] {
  return {
    id: row.id,
    name: row.name,
    note: row.note,
    servings: Number(row.servings),
    cookedWeightG: num(row.cookedWeightG),
    defaultUnit: row.defaultUnit as 'g' | 'serving',
    ingredients: lines.map((line) => ({
      foodId: line.foodId,
      foodName: line.food.name,
      quantity: Number(line.quantity),
      unit: line.unit,
    })),
    archivedAt: iso(row.archivedAt),
    lastUsedAt: iso(row.lastUsedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function entry(row: EntryRow): AccountExport['entries'][number] {
  return {
    id: row.id,
    date: row.logDate,
    meal: row.meal,
    position: row.position,
    entryType: row.entryType,
    foodId: row.foodId,
    name: row.name,
    quantity: num(row.quantity),
    unit: row.unit,
    baseAmount: num(row.baseAmount),
    snapshot:
      row.entryType === 'QUICK'
        ? null
        : {
            baseUnit: row.baseUnit!,
            per100: {
              calories: Number(row.calories100),
              protein: Number(row.protein100),
              carbs: Number(row.carbs100),
              fat: Number(row.fat100),
            },
            pieceSize: num(row.pieceSize),
            pieceLabel: row.pieceLabel,
            servingSize: num(row.servingSize),
          },
    totals: {
      calories: Number(row.calories),
      protein: Number(row.protein),
      carbs: Number(row.carbs),
      fat: Number(row.fat),
    },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Account export (spec §7): everything stored about the user. Security data (password hash,
 * sessions, tokens) is not the user's content and is left out.
 */
@Injectable()
export class AccountExportService {
  constructor(
    private readonly users: UsersRepository,
    private readonly foods: FoodsRepository,
    private readonly entries: EntriesRepository,
    private readonly goals: GoalsRepository,
  ) {}

  async export(
    user: AuthUser,
    now = new Date(),
  ): Promise<{ filename: string; file: AccountExport }> {
    const profile = await this.users.findById(user.id);
    if (!profile) throw problems.notFound();
    const [items, entries, goals] = await Promise.all([
      this.foods.listAll(user.id),
      this.entries.listAll(user.id),
      this.goals.list(user.id),
    ]);
    const recipeRows = items.filter((row) => row.kind === 'RECIPE');
    const lines = await this.foods.ingredientsFor(
      user.id,
      recipeRows.map((row) => row.id),
    );

    return {
      filename: `ember-account-${todayInTimeZone(profile.timezone, now)}.json`,
      file: {
        format: 'ember-account',
        version: 1,
        exportedAt: now.toISOString(),
        profile: {
          email: profile.email,
          displayName: profile.displayName,
          timezone: profile.timezone,
          emailVerified: profile.emailVerified,
          createdAt: profile.createdAt.toISOString(),
        },
        foods: items.filter((row) => row.kind === 'FOOD').map(food),
        recipes: recipeRows.map((row) =>
          recipe(
            row,
            lines.filter((line) => line.recipeId === row.id),
          ),
        ),
        entries: entries.map(entry),
        goals: [...goals].reverse().map((goal) => ({
          effectiveFrom: goal.effectiveFrom,
          calories: goal.calories,
          protein: goal.protein,
          carbs: goal.carbs,
          fat: goal.fat,
          createdAt: goal.createdAt.toISOString(),
        })),
      },
    };
  }
}
