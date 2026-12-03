'use client';

import {
  baseAmount,
  nutrientsFor,
  roundHalfUp,
  toStored,
  type CreateEntryRequest,
  type DayResponse,
  type EntryResponse,
  type FoodResponse,
  type Loggable,
  type QuickEntryRequest,
} from '@ember/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { nextPosition, replaceEntry, withEntry, withoutEntry } from '../day';
import { errorMessage } from '../forms';
import { dayKey, entriesApi } from './entries';
import { foodKeys } from './foods';
import { statsKeys } from './stats';

let tempCounter = 0;
const tempId = () => `temp-${Date.now()}-${++tempCounter}`;

/** The entry as the server will create it, computed with the shared calculator. */
export function optimisticFoodEntry(
  food: FoodResponse,
  item: Loggable,
  request: CreateEntryRequest,
  position: number,
): EntryResponse {
  const per100 = {
    calories: Number(item.per100.calories),
    protein: Number(item.per100.protein),
    carbs: Number(item.per100.carbs),
    fat: Number(item.per100.fat),
  };
  const isRecipe = item.kind === 'RECIPE';
  return {
    id: tempId(),
    entryType: isRecipe ? 'RECIPE' : 'FOOD',
    foodId: food.id,
    name: food.name,
    meal: request.meal,
    date: request.date,
    position,
    quantity: request.quantity,
    unit: request.unit,
    pieceLabel: isRecipe ? null : food.pieceLabel,
    baseAmount: roundHalfUp(baseAmount(item, request.quantity, request.unit), 2),
    units: [],
    snapshot: {
      baseUnit: isRecipe ? 'g' : food.baseUnit,
      per100,
      pieceSize: isRecipe ? null : food.pieceSize,
      servingSize: isRecipe ? Number(item.servingSize) : null,
    },
    ...toStored(nutrientsFor(item, request.quantity, request.unit)),
  };
}

function optimisticQuickEntry(request: QuickEntryRequest, position: number): EntryResponse {
  return {
    id: tempId(),
    entryType: 'QUICK',
    foodId: null,
    name: request.name,
    meal: request.meal,
    date: request.date,
    position,
    quantity: null,
    unit: null,
    pieceLabel: null,
    baseAmount: null,
    units: [],
    snapshot: null,
    calories: request.calories,
    protein: request.protein,
    carbs: request.carbs,
    fat: request.fat,
  };
}

/**
 * Optimistic logging (spec §8.3): the entry appears at once with calculator totals; the server's
 * entry replaces it. On failure only that entry is removed, so other pending adds survive.
 */
function useOptimisticLog<V extends { request: { date: string; meal: EntryResponse['meal'] } }>(
  send: (vars: V) => Promise<EntryResponse>,
  build: (vars: V, position: number) => EntryResponse,
) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: send,
    onMutate: async (vars: V) => {
      const key = dayKey(vars.request.date);
      await queryClient.cancelQueries({ queryKey: key });
      const day = queryClient.getQueryData<DayResponse>(key);
      const temp = build(vars, day ? nextPosition(day, vars.request.meal) : 0);
      if (day) queryClient.setQueryData(key, withEntry(day, temp));
      return { tempId: temp.id };
    },
    onSuccess: (entry, vars, context) => {
      queryClient.setQueryData<DayResponse>(dayKey(vars.request.date), (day) =>
        day && context ? replaceEntry(day, context.tempId, entry) : day,
      );
    },
    onError: (error, vars, context) => {
      queryClient.setQueryData<DayResponse>(dayKey(vars.request.date), (day) =>
        day && context ? withoutEntry(day, context.tempId) : day,
      );
      toast.show({ message: `Could not log it: ${errorMessage(error)}`, tone: 'error' });
    },
    onSettled: (_entry, _error, vars) => {
      void queryClient.invalidateQueries({ queryKey: dayKey(vars.request.date) });
      void queryClient.invalidateQueries({ queryKey: foodKeys.recent });
      void queryClient.invalidateQueries({ queryKey: statsKeys.all });
    },
  });
}

export function useLogFood() {
  return useOptimisticLog(
    (vars: { request: CreateEntryRequest; food: FoodResponse; item: Loggable }) =>
      entriesApi.create(vars.request),
    (vars, position) => optimisticFoodEntry(vars.food, vars.item, vars.request, position),
  );
}

export function useLogQuick() {
  return useOptimisticLog(
    (vars: { request: QuickEntryRequest }) => entriesApi.quick(vars.request),
    (vars, position) => optimisticQuickEntry(vars.request, position),
  );
}
