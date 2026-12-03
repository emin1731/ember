import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, ilike, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DRIZZLE, type Database, type DbExecutor } from '../db/db.tokens.js';
import { foods, recipeIngredients } from '../db/schema.js';

/** Unique index on active names (foods and recipes share one namespace). */
export const ACTIVE_NAME_INDEX = 'ux_foods_user_name_active';

export type FoodRow = typeof foods.$inferSelect;
export type FoodValues = Pick<
  typeof foods.$inferInsert,
  | 'kind'
  | 'name'
  | 'note'
  | 'baseUnit'
  | 'calories100'
  | 'protein100'
  | 'carbs100'
  | 'fat100'
  | 'pieceSize'
  | 'pieceLabel'
  | 'defaultUnit'
  | 'cookedWeightG'
  | 'servings'
>;

export interface FoodListFilter {
  q?: string;
  kind?: FoodRow['kind'];
  archived: boolean;
  page: number;
  size: number;
}

/** An ingredient line with the ingredient food's current values (for computing the recipe). */
export interface IngredientRow {
  recipeId: string;
  foodId: string;
  quantity: string;
  unit: 'g' | 'ml' | 'piece';
  position: number;
  food: Pick<
    FoodRow,
    | 'kind'
    | 'name'
    | 'archivedAt'
    | 'baseUnit'
    | 'calories100'
    | 'protein100'
    | 'carbs100'
    | 'fat100'
    | 'pieceSize'
    | 'pieceLabel'
  >;
}

export interface IngredientValues {
  foodId: string;
  quantity: string;
  unit: 'g' | 'ml' | 'piece';
}

export interface RecipeUsage {
  id: string;
  name: string;
  /** True when at least one ingredient line uses the food in pieces. */
  usesPiece: boolean;
}

/** `%`, `_` and `\` are wildcards in LIKE patterns; match them literally. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** Foods and recipes. Every method is scoped to one user (spec §9). */
@Injectable()
export class FoodsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(userId: string, id: string, db: DbExecutor = this.db) {
    const [row] = await db
      .select()
      .from(foods)
      .where(and(eq(foods.userId, userId), eq(foods.id, id)));
    return row;
  }

  /** Case-insensitive substring search, most recently used first, then by name. */
  async list(userId: string, filter: FoodListFilter): Promise<{ rows: FoodRow[]; total: number }> {
    const where = and(
      eq(foods.userId, userId),
      filter.archived ? isNotNull(foods.archivedAt) : isNull(foods.archivedAt),
      filter.kind ? eq(foods.kind, filter.kind) : undefined,
      filter.q ? ilike(foods.name, `%${escapeLike(filter.q)}%`) : undefined,
    );
    const [rows, [totals]] = await Promise.all([
      this.db
        .select()
        .from(foods)
        .where(where)
        .orderBy(sql`${foods.lastUsedAt} DESC NULLS LAST`, sql`lower(${foods.name})`, foods.id)
        .limit(filter.size)
        .offset((filter.page - 1) * filter.size),
      this.db.select({ total: count() }).from(foods).where(where),
    ]);
    return { rows, total: totals?.total ?? 0 };
  }

  /** The most recently logged non-archived foods and recipes (spec §3.4). */
  recent(userId: string, limit: number): Promise<FoodRow[]> {
    return this.db
      .select()
      .from(foods)
      .where(and(eq(foods.userId, userId), isNull(foods.archivedAt), isNotNull(foods.lastUsedAt)))
      .orderBy(sql`${foods.lastUsedAt} DESC`, foods.id)
      .limit(limit);
  }

  /** Every food and recipe of the user, archived ones included, by name (account export). */
  listAll(userId: string): Promise<FoodRow[]> {
    return this.db
      .select()
      .from(foods)
      .where(eq(foods.userId, userId))
      .orderBy(sql`lower(${foods.name})`, foods.id);
  }

  /** Active foods (not recipes), by name: what the food export contains. */
  listActiveFoods(userId: string): Promise<FoodRow[]> {
    return this.db
      .select()
      .from(foods)
      .where(and(eq(foods.userId, userId), eq(foods.kind, 'FOOD'), isNull(foods.archivedAt)))
      .orderBy(sql`lower(${foods.name})`, foods.id);
  }

  async countActive(userId: string, db: DbExecutor = this.db): Promise<number> {
    const [row] = await db
      .select({ total: count() })
      .from(foods)
      .where(and(eq(foods.userId, userId), isNull(foods.archivedAt)));
    return row?.total ?? 0;
  }

  async insert(userId: string, values: FoodValues, db: DbExecutor = this.db): Promise<FoodRow> {
    const [row] = await db
      .insert(foods)
      .values({ ...values, userId })
      .returning();
    return row!;
  }

  async update(userId: string, id: string, values: FoodValues, db: DbExecutor = this.db) {
    const [row] = await db
      .update(foods)
      .set({ ...values, updatedAt: sql`now()` })
      .where(and(eq(foods.userId, userId), eq(foods.id, id)))
      .returning();
    return row;
  }

  /** Archives (keeping the first archive time) or restores. */
  async setArchived(userId: string, id: string, archived: boolean, db: DbExecutor = this.db) {
    const [row] = await db
      .update(foods)
      .set({ archivedAt: archived ? sql`coalesce(${foods.archivedAt}, now())` : null })
      .where(and(eq(foods.userId, userId), eq(foods.id, id)))
      .returning();
    return row;
  }

  async findManyByIds(userId: string, ids: string[], db: DbExecutor = this.db): Promise<FoodRow[]> {
    if (ids.length === 0) return [];
    return db
      .select()
      .from(foods)
      .where(and(eq(foods.userId, userId), inArray(foods.id, ids)));
  }

  /** The ingredient lines of the user's recipes, in order, with each ingredient food's values. */
  async ingredientsFor(
    userId: string,
    recipeIds: string[],
    db: DbExecutor = this.db,
  ): Promise<IngredientRow[]> {
    if (recipeIds.length === 0) return [];
    const recipe = alias(foods, 'recipe');
    return db
      .select({
        recipeId: recipeIngredients.recipeId,
        foodId: recipeIngredients.foodId,
        quantity: recipeIngredients.quantity,
        unit: recipeIngredients.unit,
        position: recipeIngredients.position,
        food: {
          kind: foods.kind,
          name: foods.name,
          archivedAt: foods.archivedAt,
          baseUnit: foods.baseUnit,
          calories100: foods.calories100,
          protein100: foods.protein100,
          carbs100: foods.carbs100,
          fat100: foods.fat100,
          pieceSize: foods.pieceSize,
          pieceLabel: foods.pieceLabel,
        },
      })
      .from(recipeIngredients)
      .innerJoin(recipe, eq(recipe.id, recipeIngredients.recipeId))
      .innerJoin(foods, eq(foods.id, recipeIngredients.foodId))
      .where(and(inArray(recipeIngredients.recipeId, recipeIds), eq(recipe.userId, userId)))
      .orderBy(recipeIngredients.recipeId, recipeIngredients.position);
  }

  /** Replaces a recipe's ingredient lines (the caller has checked the recipe belongs to the user). */
  async replaceIngredients(recipeId: string, lines: IngredientValues[], db: DbExecutor = this.db) {
    await db.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId));
    if (lines.length === 0) return;
    await db
      .insert(recipeIngredients)
      .values(lines.map((line, position) => ({ ...line, recipeId, position })));
  }

  /** Marks foods as just used (ranking in search and recent foods). Archived foods are skipped. */
  async touchLastUsed(userId: string, ids: string[], db: DbExecutor = this.db): Promise<void> {
    if (ids.length === 0) return;
    await db
      .update(foods)
      .set({ lastUsedAt: sql`now()` })
      .where(and(eq(foods.userId, userId), inArray(foods.id, ids), isNull(foods.archivedAt)));
  }

  /** Active foods and recipes whose lower-cased name is one of `names` (already lower-cased). */
  async findActiveByLowerNames(
    userId: string,
    names: string[],
    db: DbExecutor = this.db,
  ): Promise<FoodRow[]> {
    if (names.length === 0) return [];
    return db
      .select()
      .from(foods)
      .where(
        and(
          eq(foods.userId, userId),
          isNull(foods.archivedAt),
          inArray(sql`lower(${foods.name})`, names),
        ),
      );
  }

  async insertMany(userId: string, values: FoodValues[], db: DbExecutor = this.db): Promise<void> {
    if (values.length === 0) return;
    await db.insert(foods).values(values.map((v) => ({ ...v, userId })));
  }

  /** {@link recipesUsing} for several foods at once, keyed by food id. */
  async recipesUsingAny(
    userId: string,
    foodIds: string[],
    db: DbExecutor = this.db,
  ): Promise<Map<string, RecipeUsage[]>> {
    const byFood = new Map<string, RecipeUsage[]>();
    if (foodIds.length === 0) return byFood;
    const recipe = alias(foods, 'recipe');
    const rows = await db
      .select({
        foodId: recipeIngredients.foodId,
        id: recipe.id,
        name: recipe.name,
        usesPiece: sql<boolean>`bool_or(${recipeIngredients.unit} = 'piece')`,
      })
      .from(recipeIngredients)
      .innerJoin(recipe, eq(recipe.id, recipeIngredients.recipeId))
      .where(and(inArray(recipeIngredients.foodId, foodIds), eq(recipe.userId, userId)))
      .groupBy(recipeIngredients.foodId, recipe.id, recipe.name)
      .orderBy(recipe.name);
    for (const { foodId, ...usage } of rows) {
      byFood.set(foodId, [...(byFood.get(foodId) ?? []), usage]);
    }
    return byFood;
  }

  /** The user's recipes (active or archived) that use a food as an ingredient. */
  async recipesUsing(userId: string, foodId: string): Promise<RecipeUsage[]> {
    const recipe = alias(foods, 'recipe');
    return this.db
      .select({
        id: recipe.id,
        name: recipe.name,
        usesPiece: sql<boolean>`bool_or(${recipeIngredients.unit} = 'piece')`,
      })
      .from(recipeIngredients)
      .innerJoin(recipe, eq(recipe.id, recipeIngredients.recipeId))
      .where(and(eq(recipeIngredients.foodId, foodId), eq(recipe.userId, userId)))
      .groupBy(recipe.id, recipe.name)
      .orderBy(recipe.name);
  }
}
