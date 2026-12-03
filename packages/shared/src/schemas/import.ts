import '../zod-setup.js';
import { z } from 'zod';
import { LIMITS } from '../limits.js';
import { fieldErrorSchema, type FieldError } from './common.js';
import { foodRequestSchema, type FoodRequest } from './foods.js';

const { import: I } = LIMITS;
const fmt = (n: number) => n.toLocaleString('en-US');

/**
 * The food import/export file, version 1 (spec §7). Items are checked one by one afterwards, so a
 * bad item is reported instead of rejecting the whole file. Unknown fields are ignored.
 */
export const importFileSchema = z.looseObject({
  version: z.literal(1, { error: 'Only version 1 files can be imported' }),
  exportedAt: z.unknown().optional(),
  foods: z
    .array(z.unknown(), { error: 'Add a "foods" list' })
    .min(I.foodsMin, 'The file has no foods')
    .max(I.foodsMax, `Import at most ${fmt(I.foodsMax)} foods at a time`),
});
export type ImportFile = z.infer<typeof importFileSchema>;

/** A valid food from the file (or an existing food), normalized like a food request. */
export type ImportedFood = Omit<FoodRequest, 'kind'>;

export const importedFoodSchema = z.object({
  name: z.string(),
  note: z.string().nullable(),
  baseUnit: z.enum(['g', 'ml']),
  calories100: z.number(),
  protein100: z.number(),
  carbs100: z.number(),
  fat100: z.number(),
  pieceSize: z.number().nullable(),
  pieceLabel: z.string().nullable(),
  defaultUnit: z.enum(['g', 'ml', 'piece']),
});

/** Food request fields → the names used in the file. */
const FILE_FIELDS: Record<string, string> = {
  baseUnit: 'per',
  calories100: 'calories',
  protein100: 'protein',
  carbs100: 'carbs',
  fat100: 'fat',
};

const PER = { '100g': 'g', '100ml': 'ml' } as const;

export type ImportItemResult =
  { success: true; food: ImportedFood } | { success: false; reasons: FieldError[] };

/**
 * Validates one item of the file with the food form's own schema (spec §7), so the rules are
 * identical. Reasons use the file's field names (`calories`, `per`, …).
 */
export function parseImportItem(item: unknown): ImportItemResult {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    return { success: false, reasons: [{ field: 'item', message: 'Each food must be an object' }] };
  }
  const v = item as Record<string, unknown>;
  const reasons: FieldError[] = [];
  const baseUnit = PER[v.per as keyof typeof PER];
  if (!baseUnit) reasons.push({ field: 'per', message: 'Use "100g" or "100ml"' });

  const result = foodRequestSchema.safeParse({
    kind: 'FOOD',
    name: v.name,
    note: v.note,
    // With a bad `per`, still check the other fields (as grams) to report every problem at once.
    baseUnit: baseUnit ?? 'g',
    calories100: v.calories,
    protein100: v.protein,
    carbs100: v.carbs,
    fat100: v.fat,
    pieceSize: v.pieceSize,
    pieceLabel: v.pieceLabel,
    defaultUnit: v.defaultUnit,
  });
  if (!result.success) {
    for (const issue of result.error.issues) {
      const [first, ...rest] = issue.path.map(String);
      const field = [FILE_FIELDS[first ?? ''] ?? first ?? 'item', ...rest].join('.');
      reasons.push({ field, message: issue.message });
    }
  }
  if (reasons.length > 0 || !result.success) return { success: false, reasons };
  const { kind: _kind, ...food } = result.data;
  return { success: true, food };
}

/** The item's name for reports, if it has a usable one. */
export function importItemName(item: unknown): string | null {
  const name = (item as { name?: unknown } | null)?.name;
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : null;
}

/** One food as written to an export file: optional fields are left out when empty. */
export interface ExportedFood {
  name: string;
  note?: string;
  per: '100g' | '100ml';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  pieceSize?: number;
  pieceLabel?: string;
  defaultUnit: 'g' | 'ml' | 'piece';
}

export interface FoodExportFile {
  version: 1;
  exportedAt: string;
  foods: ExportedFood[];
}

export function toExportedFood(food: ImportedFood): ExportedFood {
  return {
    name: food.name,
    ...(food.note ? { note: food.note } : {}),
    per: food.baseUnit === 'g' ? '100g' : '100ml',
    calories: food.calories100,
    protein: food.protein100,
    carbs: food.carbs100,
    fat: food.fat100,
    ...(food.pieceSize !== null ? { pieceSize: food.pieceSize } : {}),
    ...(food.pieceLabel ? { pieceLabel: food.pieceLabel } : {}),
    defaultUnit: food.defaultUnit,
  };
}

/** Why updating a food would break recipes, and which recipes. */
export const importWarningSchema = z.object({
  message: z.string(),
  recipes: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** `POST /api/foods/import/preview` (spec §7). `index` is the item's position in `foods`, from 0. */
export const importPreviewResponseSchema = z.object({
  new: z.array(z.object({ index: z.number().int(), food: importedFoodSchema })),
  duplicates: z.array(
    z.object({
      index: z.number().int(),
      existing: importedFoodSchema.extend({ id: z.string() }),
      imported: importedFoodSchema,
      /** Set when "Update existing" would break recipes: that item would then be invalid. */
      warning: importWarningSchema.nullable(),
    }),
  ),
  invalid: z.array(
    z.object({
      index: z.number().int(),
      name: z.string().nullable(),
      reasons: z.array(fieldErrorSchema),
    }),
  ),
  limit: z.object({
    /** Active foods and recipes now. */
    active: z.number().int(),
    max: z.number().int(),
    /** New foods the import would add. */
    adding: z.number().int(),
    exceeded: z.boolean(),
  }),
});
export type ImportPreviewResponse = z.infer<typeof importPreviewResponseSchema>;

export const duplicateStrategySchema = z.enum(['SKIP', 'UPDATE']);
export type DuplicateStrategy = z.infer<typeof duplicateStrategySchema>;

export const importQuerySchema = z.strictObject({
  duplicateStrategy: duplicateStrategySchema.default('SKIP'),
});
export type ImportQuery = z.output<typeof importQuerySchema>;

/** `POST /api/foods/import`: what happened to the file's items. */
export const importResultSchema = z.object({
  created: z.number().int(),
  updated: z.number().int(),
  skipped: z.number().int(),
  invalid: z.number().int(),
});
export type ImportResult = z.infer<typeof importResultSchema>;
