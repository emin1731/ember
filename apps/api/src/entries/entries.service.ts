import { Injectable } from '@nestjs/common';
import {
  baseAmount,
  isDateInBounds,
  LIMITS,
  MEALS,
  roundHalfUp,
  scale,
  sumStored,
  toPrecise,
  toStored,
  UnitNotAllowedError,
  type CopyEntriesRequest,
  type CreateEntryRequest,
  type DayResponse,
  type EntryListResponse,
  type EntryResponse,
  type Loggable,
  type QuickEntryRequest,
  type Unit,
  type UpdateEntryRequest,
} from '@ember/shared';
import type { Decimal } from 'decimal.js';
import type { AuthUser } from '../auth/auth.types.js';
import { problems } from '../common/problems.js';
import type { DbExecutor } from '../db/db.tokens.js';
import { UnitOfWork } from '../db/unit-of-work.js';
import { FoodsRepository, type FoodRow } from '../foods/foods.repository.js';
import { RecipesService } from '../foods/recipes.service.js';
import { GoalsRepository } from '../goals/goals.repository.js';
import { toGoalSnapshot } from '../goals/goals.service.js';
import {
  EntriesRepository,
  type EntryPatch,
  type EntryValues,
  type Meal,
} from './entries.repository.js';
import { snapshotOf, toEntryResponse } from './entry.mapper.js';

const str = (value: number) => String(value);

const FOOD_ENTRY_FIELDS = ['quantity', 'unit'] as const;
const QUICK_ENTRY_FIELDS = ['name', 'calories', 'protein', 'carbs', 'fat'] as const;

/** The snapshot columns copied from a food when it is logged (spec §4). */
function foodSnapshot(food: FoodRow): Loggable {
  return {
    kind: 'FOOD',
    baseUnit: food.baseUnit,
    per100: {
      calories: food.calories100!,
      protein: food.protein100!,
      carbs: food.carbs100!,
      fat: food.fat100!,
    },
    pieceSize: food.pieceSize,
  };
}

@Injectable()
export class EntriesService {
  constructor(
    private readonly entries: EntriesRepository,
    private readonly foods: FoodsRepository,
    private readonly goals: GoalsRepository,
    private readonly recipes: RecipesService,
    private readonly uow: UnitOfWork,
  ) {}

  /**
   * A day's log: all four meals in order with their entries and subtotals, the day's totals and
   * the goal in effect that day. Totals are sums of the stored entry totals (spec §4). Any valid
   * date can be read.
   */
  async day(user: AuthUser, date: string): Promise<DayResponse> {
    const [rows, goal] = await Promise.all([
      this.entries.listForDay(user.id, date),
      this.goals.forDate(user.id, date),
    ]);
    const entries = rows.map(toEntryResponse);
    const meals = MEALS.map((meal) => {
      const items = entries.filter((e) => e.meal === meal);
      return { meal, entries: items, totals: sumStored(items) };
    });
    return { date, meals, totals: sumStored(entries), goal: goal ? toGoalSnapshot(goal) : null };
  }

  /**
   * Logs a food or a recipe: copies its nutrition into the entry and computes the totals from
   * that copy, so later changes to the food or recipe never touch the entry (spec §4).
   */
  async create(user: AuthUser, request: CreateEntryRequest): Promise<EntryResponse> {
    this.assertWritableDate(user, request.date, 'date');
    const food = await this.foods.findById(user.id, request.foodId);
    if (!food) throw problems.notFound();
    if (food.archivedAt) throw problems.foodArchived();

    const values =
      food.kind === 'RECIPE'
        ? await this.recipeEntryValues(user, food, request)
        : {
            entryType: 'FOOD' as const,
            foodId: food.id,
            name: food.name,
            baseUnit: food.baseUnit,
            calories100: food.calories100,
            protein100: food.protein100,
            carbs100: food.carbs100,
            fat100: food.fat100,
            pieceSize: food.pieceSize,
            pieceLabel: food.pieceLabel,
            servingSize: null,
            ...this.logged(foodSnapshot(food), request.quantity, request.unit),
          };

    return this.uow.run(async (tx) => {
      const row = await this.insertAtEnd(user, request.date, request.meal, values, tx);
      await this.foods.touchLastUsed(user.id, [food.id], tx);
      return toEntryResponse(row);
    });
  }

  /**
   * A recipe entry: the snapshot keeps the computed per-100 g values and serving size with 6
   * decimals; the totals come from the exact values, so 1 serving matches the hand calculation.
   */
  private async recipeEntryValues(user: AuthUser, recipe: FoodRow, request: CreateEntryRequest) {
    const { computed } = await this.recipes.compute(user, recipe);
    if (!computed) throw problems.field('foodId', 'This recipe has no ingredients');
    const per100 = toPrecise(computed.per100);
    return {
      entryType: 'RECIPE' as const,
      foodId: recipe.id,
      name: recipe.name,
      baseUnit: 'g' as const,
      calories100: str(per100.calories),
      protein100: str(per100.protein),
      carbs100: str(per100.carbs),
      fat100: str(per100.fat),
      pieceSize: null,
      pieceLabel: null,
      servingSize: str(roundHalfUp(computed.servingSize, 6)),
      ...this.logged(
        { kind: 'RECIPE', per100: computed.per100, servingSize: computed.servingSize },
        request.quantity,
        request.unit,
      ),
    };
  }

  /** Logs raw calories (and optional macros) without a food. */
  async createQuick(user: AuthUser, request: QuickEntryRequest): Promise<EntryResponse> {
    this.assertWritableDate(user, request.date, 'date');
    const values = {
      entryType: 'QUICK' as const,
      name: request.name,
      calories: str(request.calories),
      protein: str(request.protein),
      carbs: str(request.carbs),
      fat: str(request.fat),
    };
    const row = await this.uow.run((tx) =>
      this.insertAtEnd(user, request.date, request.meal, values, tx),
    );
    return toEntryResponse(row);
  }

  /**
   * Edits an entry. Food entries recalculate from their own snapshot, never from the current food
   * (spec §4). Moving to another meal or day appends the entry there.
   */
  async update(user: AuthUser, id: string, patch: UpdateEntryRequest): Promise<EntryResponse> {
    const row = await this.entries.findById(user.id, id);
    if (!row) throw problems.notFound();

    const isQuick = row.entryType === 'QUICK';
    const notAllowed = (isQuick ? FOOD_ENTRY_FIELDS : QUICK_ENTRY_FIELDS).filter(
      (field) => patch[field] !== undefined,
    );
    if (notAllowed.length > 0) {
      throw problems.validation(
        notAllowed.map((field) => ({ field, message: 'Not allowed for this kind of entry' })),
      );
    }

    const values: EntryPatch = {};
    if (isQuick) {
      if (patch.name !== undefined) values.name = patch.name;
      for (const key of ['calories', 'protein', 'carbs', 'fat'] as const) {
        if (patch[key] !== undefined) values[key] = str(patch[key]);
      }
    } else if (patch.quantity !== undefined || patch.unit !== undefined) {
      Object.assign(
        values,
        this.logged(snapshotOf(row)!, patch.quantity ?? row.quantity!, patch.unit ?? row.unit!),
      );
    }

    const date = patch.date ?? row.logDate;
    const meal = patch.meal ?? row.meal;
    if (date !== row.logDate) this.assertWritableDate(user, date, 'date');

    return this.uow.run(async (tx) => {
      if (date !== row.logDate || meal !== row.meal) {
        if (date !== row.logDate) await this.assertRoomFor(user, date, 1, tx);
        values.logDate = date;
        values.meal = meal;
        values.position = (await this.entries.maxPosition(user.id, date, meal, tx)) + 1;
      }
      return toEntryResponse((await this.entries.update(user.id, id, values, tx))!);
    });
  }

  /**
   * Copies a meal (into `toMeal`, default the same meal) or a whole day (into the same meals) to
   * another date. Copies keep their snapshots and totals and go after the target meal's entries.
   */
  async copy(user: AuthUser, request: CopyEntriesRequest): Promise<EntryListResponse> {
    const toMeal = request.fromMeal ? (request.toMeal ?? request.fromMeal) : undefined;
    if (request.fromDate === request.toDate && (!request.fromMeal || toMeal === request.fromMeal)) {
      throw problems.field('toDate', 'Choose a different day or meal to copy to');
    }
    this.assertWritableDate(user, request.toDate, 'toDate');

    const source = await this.entries.listForDay(user.id, request.fromDate, request.fromMeal);
    if (source.length === 0) return { items: [] };

    return this.uow.run(async (tx) => {
      await this.assertRoomFor(user, request.toDate, source.length, tx);
      const nextPosition = new Map<Meal, number>();
      const values: EntryValues[] = [];
      for (const entry of source) {
        const meal = toMeal ?? entry.meal;
        const position =
          nextPosition.get(meal) ??
          (await this.entries.maxPosition(user.id, request.toDate, meal, tx)) + 1;
        nextPosition.set(meal, position + 1);
        const { id: _id, userId: _userId, createdAt: _c, updatedAt: _u, ...copied } = entry;
        values.push({ ...copied, logDate: request.toDate, meal, position });
      }
      const rows = await this.entries.insertMany(user.id, values, tx);
      const foodIds = [...new Set(source.flatMap((e) => (e.foodId ? [e.foodId] : [])))];
      await this.foods.touchLastUsed(user.id, foodIds, tx);
      return { items: rows.map(toEntryResponse) };
    });
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    if (!(await this.entries.delete(user.id, id))) throw problems.notFound();
  }

  /** Quantity, unit, base amount and totals for a logged quantity of a snapshot. */
  protected logged(snapshot: Loggable, quantity: number | string, unit: Unit) {
    let amount: Decimal;
    try {
      amount = baseAmount(snapshot, quantity, unit);
    } catch (error) {
      if (error instanceof UnitNotAllowedError) {
        throw problems.field('unit', 'This unit is not available for this food');
      }
      throw error;
    }
    if (amount.gt(LIMITS.entry.baseAmountMax)) {
      throw problems.field(
        'quantity',
        `That is more than ${LIMITS.entry.baseAmountMax.toLocaleString('en-US')} g or ml`,
      );
    }
    const totals = toStored(scale(snapshot.per100, amount));
    return {
      quantity: String(quantity),
      unit,
      baseAmount: str(roundHalfUp(amount, 2)),
      calories: str(totals.calories),
      protein: str(totals.protein),
      carbs: str(totals.carbs),
      fat: str(totals.fat),
    };
  }

  /** Spec §3.4: entries can be written from 2000-01-01 to today + 365 days (user's timezone). */
  protected assertWritableDate(user: AuthUser, date: string, field: string): void {
    if (!isDateInBounds(date, user.timezone)) {
      throw problems.field(field, 'Choose a date between 2000-01-01 and one year from today');
    }
  }

  protected async assertRoomFor(user: AuthUser, date: string, adding: number, tx: DbExecutor) {
    if ((await this.entries.countForDay(user.id, date, tx)) + adding > LIMITS.entry.perDayMax) {
      throw problems.limitReached(`A day can have up to ${LIMITS.entry.perDayMax} entries.`);
    }
  }

  /** Inserts after the existing entries of the meal, within the daily limit. */
  protected async insertAtEnd(
    user: AuthUser,
    date: string,
    meal: Meal,
    values: Omit<EntryValues, 'logDate' | 'meal' | 'position'>,
    tx: DbExecutor,
  ) {
    await this.assertRoomFor(user, date, 1, tx);
    const position = (await this.entries.maxPosition(user.id, date, meal, tx)) + 1;
    const [row] = await this.entries.insertMany(
      user.id,
      [{ ...values, logDate: date, meal, position }],
      tx,
    );
    return row!;
  }
}
