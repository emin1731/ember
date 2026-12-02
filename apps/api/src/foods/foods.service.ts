import { Injectable } from '@nestjs/common';
import {
  LIMITS,
  type FoodListQuery,
  type FoodListResponse,
  type FoodRecentResponse,
  type FoodRequest,
  type FoodResponse,
} from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { problems } from '../common/problems.js';
import { isUniqueViolation } from '../db/db-errors.js';
import type { DbExecutor } from '../db/db.tokens.js';
import { UnitOfWork } from '../db/unit-of-work.js';
import { foodValues, toFoodResponse } from './food.mapper.js';
import { FoodsRepository, type FoodRow } from './foods.repository.js';

/** Unique index on active names (shared by foods and recipes). */
const ACTIVE_NAME_INDEX = 'ux_foods_user_name_active';

@Injectable()
export class FoodsService {
  constructor(
    private readonly foods: FoodsRepository,
    private readonly uow: UnitOfWork,
  ) {}

  async list(user: AuthUser, query: FoodListQuery): Promise<FoodListResponse> {
    const { rows, total } = await this.foods.list(user.id, query);
    return { items: rows.map(toFoodResponse), page: query.page, size: query.size, total };
  }

  async recent(user: AuthUser, limit: number): Promise<FoodRecentResponse> {
    return { items: (await this.foods.recent(user.id, limit)).map(toFoodResponse) };
  }

  async get(user: AuthUser, id: string): Promise<FoodResponse> {
    return toFoodResponse(await this.find(user, id));
  }

  async create(user: AuthUser, food: FoodRequest): Promise<FoodResponse> {
    const row = await this.withNameCheck(() =>
      this.uow.run(async (tx) => {
        await this.assertBelowLimit(user, tx);
        return this.foods.insert(user.id, foodValues(food), tx);
      }),
    );
    return toFoodResponse(row);
  }

  /** Full update. Past log entries keep their snapshots, so they never change (spec §4). */
  async update(user: AuthUser, id: string, food: FoodRequest): Promise<FoodResponse> {
    const existing = await this.find(user, id);
    if (existing.kind !== food.kind) {
      throw problems.field('kind', 'A food cannot become a recipe or the other way round');
    }
    await this.assertRecipesStillWork(user, existing, food);

    const row = await this.withNameCheck(() => this.foods.update(user.id, id, foodValues(food)));
    return toFoodResponse(row!);
  }

  /** Delete = archive: hidden from search and lists, kept for history and recipes. */
  async archive(user: AuthUser, id: string): Promise<void> {
    if (!(await this.foods.setArchived(user.id, id, true))) throw problems.notFound();
  }

  async restore(user: AuthUser, id: string): Promise<FoodResponse> {
    const existing = await this.find(user, id);
    if (existing.archivedAt === null) return toFoodResponse(existing);
    const row = await this.withNameCheck(() =>
      this.uow.run(async (tx) => {
        await this.assertBelowLimit(user, tx);
        return this.foods.setArchived(user.id, id, false, tx);
      }),
    );
    return toFoodResponse(row!);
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
