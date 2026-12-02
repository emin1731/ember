import {
  foodListResponseSchema,
  foodRecentResponseSchema,
  foodResponseSchema,
  recipeDetailResponseSchema,
  type FoodRequestInput,
  type FoodResponse,
  type RecipeDetailResponse,
  type RecipeRequestInput,
} from '@ember/shared';
import { apiFetch } from './client';

/** Active foods, active recipes, everything archived, or all active items (add-food search). */
export type FoodFilter = 'FOOD' | 'RECIPE' | 'ARCHIVED' | 'ALL';

export interface FoodListParams {
  q?: string;
  filter: FoodFilter;
  page: number;
  size?: number;
}

function listQuery({ q, filter, page, size }: FoodListParams): string {
  const params = new URLSearchParams({ page: String(page) });
  if (size) params.set('size', String(size));
  if (q) params.set('q', q);
  if (filter === 'ARCHIVED') params.set('archived', 'true');
  else if (filter !== 'ALL') params.set('kind', filter);
  return params.toString();
}

export const foodsApi = {
  list: (params: FoodListParams, signal?: AbortSignal) =>
    apiFetch(`/foods?${listQuery(params)}`, { signal, schema: foodListResponseSchema }),
  recent: (limit: number, signal?: AbortSignal) =>
    apiFetch(`/foods/recent?limit=${limit}`, { signal, schema: foodRecentResponseSchema }),
  get: (id: string, signal?: AbortSignal) =>
    apiFetch(`/foods/${id}`, { signal, schema: foodResponseSchema }),
  create: (body: FoodRequestInput): Promise<FoodResponse> =>
    apiFetch('/foods', { method: 'POST', body, schema: foodResponseSchema }),
  update: (id: string, body: FoodRequestInput): Promise<FoodResponse> =>
    apiFetch(`/foods/${id}`, { method: 'PUT', body, schema: foodResponseSchema }),
  getRecipe: (id: string, signal?: AbortSignal) =>
    apiFetch(`/foods/${id}`, { signal, schema: recipeDetailResponseSchema }),
  createRecipe: (body: RecipeRequestInput): Promise<RecipeDetailResponse> =>
    apiFetch('/foods', { method: 'POST', body, schema: recipeDetailResponseSchema }),
  updateRecipe: (id: string, body: RecipeRequestInput): Promise<RecipeDetailResponse> =>
    apiFetch(`/foods/${id}`, { method: 'PUT', body, schema: recipeDetailResponseSchema }),
  archive: (id: string) => apiFetch<void>(`/foods/${id}`, { method: 'DELETE' }),
  restore: (id: string): Promise<FoodResponse> =>
    apiFetch(`/foods/${id}/restore`, { method: 'POST', schema: foodResponseSchema }),
};

export const foodKeys = {
  all: ['foods'] as const,
  list: (q: string, filter: FoodFilter) => ['foods', 'list', { q, filter }] as const,
  detail: (id: string) => ['foods', 'detail', id] as const,
  recent: ['foods', 'recent'] as const,
};
