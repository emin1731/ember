import { Injectable } from '@nestjs/common';
import {
  LIMITS,
  type FoodListQuery,
  type FoodListResponse,
  type FoodOrRecipeRequest,
  type FoodRecentResponse,
  type FoodRequest,
  type FoodResponse,
  type RecipeDetailResponse,
  type RecipeRequest,
} from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { problems } from '../common/problems.js';
import { isUniqueViolation } from '../db/db-errors.js';
import type { DbExecutor } from '../db/db.tokens.js';
import { UnitOfWork } from '../db/unit-of-work.js';
import { foodValues, recipeValues, toFoodResponse } from './food.mapper.js';
import { FoodsRepository, type FoodRow, type IngredientValues } from './foods.repository.js';
import { RecipesService } from './recipes.service.js';

/** Unique index on active names (shared by foods and recipes). */
const ACTIVE_NAME_INDEX = 'ux_foods_user_name_active';

@Injectable()
export class FoodsService {
  constructor(
    private readonly foods: FoodsRepository,
    private readonly recipes: RecipesService,
    private readonly uow: UnitOfWork,
  ) {}

  async list(user: AuthUser, query: FoodListQuery): Promise<FoodListResponse> {
    const { rows, total } = await this.foods.list(user.id, query);
    const items = await this.recipes.toResponses(user, rows);
    return { items, page: query.page, size: query.size, total };
  }

  async recent(user: AuthUser, limit: number): Promise<FoodRecentResponse> {
    return { items: await this.recipes.toResponses(user, await this.foods.recent(user.id, limit)) };
  }

  /** A food, or a recipe with its ingredients and computed values. */
  async get(user: AuthUser, id: string): Promise<FoodResponse | RecipeDetailResponse> {
    return this.respond(user, await this.find(user, id));
  }

  async create(
    user: AuthUser,
    request: FoodOrRecipeRequest,
  ): Promise<FoodResponse | RecipeDetailResponse> {
    const lines =
      request.kind === 'RECIPE'
        ? await this.recipes.validateIngredients(user, request.ingredients)
        : undefined;
    const row = await this.withNameCheck(() =>
      this.uow.run(async (tx) => {
        await this.assertBelowLimit(user, tx);
        const created = await this.foods.insert(user.id, this.valuesOf(request), tx);
        if (lines) await this.foods.replaceIngredients(created.id, lines, tx);
        return created;
      }),
    );
    return this.respond(user, row);
  }

  /** Full update. Past log entries keep their snapshots, so they never change (spec §4). */
  async update(
    user: AuthUser,
    id: string,
    request: FoodOrRecipeRequest,
  ): Promise<FoodResponse | RecipeDetailResponse> {
    const existing = await this.find(user, id);
    if (existing.kind !== request.kind) {
      throw problems.field('kind', 'A food cannot become a recipe or the other way round');
    }
    let lines: IngredientValues[] | undefined;
    if (request.kind === 'RECIPE') {
      lines = await this.recipes.validateIngredients(user, request.ingredients, id);
    } else {
      await this.assertRecipesStillWork(user, existing, request);
    }

    const row = await this.withNameCheck(() =>
      this.uow.run(async (tx) => {
        const updated = await this.foods.update(user.id, id, this.valuesOf(request), tx);
        if (lines) await this.foods.replaceIngredients(id, lines, tx);
        return updated!;
      }),
    );
    return this.respond(user, row);
  }

  /** Delete = archive: hidden from search and lists, kept for history and recipes. */
  async archive(user: AuthUser, id: string): Promise<void> {
    if (!(await this.foods.setArchived(user.id, id, true))) throw problems.notFound();
  }

  async restore(user: AuthUser, id: string): Promise<FoodResponse> {
    const existing = await this.find(user, id);
    if (existing.archivedAt === null) return (await this.recipes.toResponses(user, [existing]))[0]!;
    const row = await this.withNameCheck(() =>
      this.uow.run(async (tx) => {
        await this.assertBelowLimit(user, tx);
        return this.foods.setArchived(user.id, id, false, tx);
      }),
    );
    return (await this.recipes.toResponses(user, [row!]))[0]!;
  }

  private valuesOf(request: FoodOrRecipeRequest) {
    return request.kind === 'RECIPE' ? recipeValues(request as RecipeRequest) : foodValues(request);
  }

  private respond(user: AuthUser, row: FoodRow): Promise<FoodResponse | RecipeDetailResponse> {
    return row.kind === 'RECIPE'
      ? this.recipes.detail(user, row)
      : Promise.resolve(toFoodResponse(row));
  }

  private async find(user: AuthUser, id: string): Promise<FoodRow> {
    const row = await this.foods.findById(user.id, id);
    if (!row) throw problems.notFound();
    return row;
  }

  private async assertBelowLimit(user: AuthUser, db: DbExecutor): Promise<void> {
    if ((await this.foods.countActive(user.id, db)) >= LIMITS.perUser.activeFoodsMax) {
      throw problems.limitReached(
        `You can have up to ${LIMITS.perUser.activeFoodsMax.toLocaleString('en-US')} active foods and recipes. Archive some first.`,
      );
    }
  }

  /**
   * Spec §3.2: while recipes use a food, its base unit cannot change, and its piece size cannot be
   * removed if any recipe uses it in pieces. Other changes are fine; those recipes recalculate.
   */
  private async assertRecipesStillWork(user: AuthUser, existing: FoodRow, food: FoodRequest) {
    const baseUnitChanged = existing.baseUnit !== food.baseUnit;
    const pieceRemoved = existing.pieceSize !== null && food.pieceSize === null;
    if (!baseUnitChanged && !pieceRemoved) return;

    const recipes = await this.foods.recipesUsing(user.id, existing.id);
    const blocking = baseUnitChanged ? recipes : recipes.filter((r) => r.usesPiece);
    if (blocking.length > 0) {
      throw problems.foodInUse(
        baseUnitChanged
          ? 'Recipes use this food, so its unit cannot change.'
          : 'Recipes use this food in pieces, so its piece size cannot be removed.',
        blocking.map(({ id, name }) => ({ id, name })),
      );
    }
  }

  private async withNameCheck<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (isUniqueViolation(error, ACTIVE_NAME_INDEX)) throw problems.duplicateName();
      throw error;
    }
  }
}
