import { Injectable } from '@nestjs/common';
import {
  allowedUnits,
  type FieldError,
  type FoodResponse,
  type RecipeComputation,
  type RecipeDetailResponse,
  type RecipeIngredientRequest,
} from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { problems } from '../common/problems.js';
import type { DbExecutor } from '../db/db.tokens.js';
import { toFoodResponse, toRecipeDetail } from './food.mapper.js';
import {
  FoodsRepository,
  type FoodRow,
  type IngredientRow,
  type IngredientValues,
} from './foods.repository.js';
import { computeRecipeRow, foodNutrition } from './recipe.calc.js';

/** Recipe rules (spec §3.3) and computed values; FoodsService does the writes. */
@Injectable()
export class RecipesService {
  constructor(private readonly foods: FoodsRepository) {}

  /**
   * Checks ingredient lines: each food must be the user's (404 otherwise), a food rather than a
   * recipe, logged in a unit it allows, and not archived unless it was already in this recipe.
   */
  async validateIngredients(
    user: AuthUser,
    lines: RecipeIngredientRequest[],
    recipeId?: string,
  ): Promise<IngredientValues[]> {
    const ids = [...new Set(lines.map((line) => line.foodId))];
    const byId = new Map((await this.foods.findManyByIds(user.id, ids)).map((f) => [f.id, f]));
    if (byId.size !== ids.length) throw problems.notFound();

    const alreadyIn = recipeId
      ? new Set((await this.foods.ingredientsFor(user.id, [recipeId])).map((i) => i.foodId))
      : new Set<string>();

    const errors: FieldError[] = [];
    lines.forEach((line, index) => {
      const food = byId.get(line.foodId)!;
      if (food.kind === 'RECIPE') {
        errors.push({
          field: `ingredients.${index}.foodId`,
          message: 'A recipe cannot be an ingredient',
        });
      } else if (food.archivedAt && !alreadyIn.has(food.id)) {
        errors.push({ field: `ingredients.${index}.foodId`, message: `${food.name} is archived` });
      } else if (!allowedUnits(foodNutrition(food)).includes(line.unit)) {
        errors.push({
          field: `ingredients.${index}.unit`,
          message: `${food.name} cannot be measured in ${line.unit}`,
        });
      }
    });
    if (errors.length > 0) throw problems.validation(errors);

    return lines.map((line) => ({
      foodId: line.foodId,
      quantity: String(line.quantity),
      unit: line.unit,
    }));
  }

  /** Ingredients and computed values of one recipe. */
  async compute(
    user: AuthUser,
    recipe: FoodRow,
    db?: DbExecutor,
  ): Promise<{ ingredients: IngredientRow[]; computed: RecipeComputation | null }> {
    const ingredients = await this.foods.ingredientsFor(user.id, [recipe.id], db);
    return { ingredients, computed: computeRecipeRow(recipe, ingredients) };
  }

  async detail(user: AuthUser, recipe: FoodRow): Promise<RecipeDetailResponse> {
    const { ingredients, computed } = await this.compute(user, recipe);
    return toRecipeDetail(recipe, ingredients, computed);
  }

  /** List items: recipes get their computed values, with one ingredient query for the whole page. */
  async toResponses(user: AuthUser, rows: FoodRow[]): Promise<FoodResponse[]> {
    const recipeIds = rows.filter((r) => r.kind === 'RECIPE').map((r) => r.id);
    const ingredients = await this.foods.ingredientsFor(user.id, recipeIds);
    return rows.map((row) =>
      row.kind === 'RECIPE'
        ? toFoodResponse(
            row,
            computeRecipeRow(
              row,
              ingredients.filter((i) => i.recipeId === row.id),
            ),
          )
        : toFoodResponse(row),
    );
  }
}
