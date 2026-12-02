import {
  currentGoalResponseSchema,
  goalListResponseSchema,
  goalResponseSchema,
  type GoalRequest,
  type GoalResponse,
} from '@ember/shared';
import { apiFetch } from './client';

export const goalKeys = {
  all: ['goals'] as const,
  list: ['goals', 'list'] as const,
  current: ['goals', 'current'] as const,
};

export const goalsApi = {
  list: (signal?: AbortSignal) => apiFetch('/goals', { signal, schema: goalListResponseSchema }),
  current: (signal?: AbortSignal) =>
    apiFetch('/goals/current', { signal, schema: currentGoalResponseSchema }),
  save: (body: GoalRequest): Promise<GoalResponse> =>
    apiFetch('/goals', { method: 'PUT', body, schema: goalResponseSchema }),
  remove: (id: string) => apiFetch<void>(`/goals/${id}`, { method: 'DELETE' }),
};
