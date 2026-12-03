import type { DuplicateStrategy, ImportedFood, ImportPreviewResponse } from '@ember/shared';
import { formatQuantity } from './format';

/** How many items an import would write with the chosen strategy. */
export function importableCount(preview: ImportPreviewResponse, strategy: DuplicateStrategy) {
  const updates =
    strategy === 'UPDATE' ? preview.duplicates.filter((d) => d.warning === null).length : 0;
  return preview.new.length + updates;
}

/** Size in bytes as the API counts it (UTF-8). */
export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** The rows of the side-by-side comparison of a duplicate: label and display value. */
export function comparisonRows(food: ImportedFood): [string, string][] {
  const unit = food.baseUnit;
  return [
    ['Name', food.name],
    ['Per', `100 ${unit}`],
    ['Calories', `${formatQuantity(food.calories100)} kcal`],
    ['Protein', `${formatQuantity(food.protein100)} g`],
    ['Carbs', `${formatQuantity(food.carbs100)} g`],
    ['Fat', `${formatQuantity(food.fat100)} g`],
    [
      'Piece',
      food.pieceSize === null
        ? '–'
        : `${formatQuantity(food.pieceSize)} ${unit}${food.pieceLabel ? ` (${food.pieceLabel})` : ''}`,
    ],
    ['Log in', food.defaultUnit === 'piece' ? 'pieces' : unit],
    ['Note', food.note ?? '–'],
  ];
}

/** "73 kcal · 10 g protein · 3.6 g carbs · 2 g fat per 100 g". */
export function describeFood(food: ImportedFood): string {
  return `${formatQuantity(food.calories100)} kcal · ${formatQuantity(food.protein100)} g protein · ${formatQuantity(food.carbs100)} g carbs · ${formatQuantity(food.fat100)} g fat per 100 ${food.baseUnit}`;
}
