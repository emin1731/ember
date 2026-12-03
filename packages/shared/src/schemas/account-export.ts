import '../zod-setup.js';
import { z } from 'zod';

const nutrients = z.object({
  calories: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
});

/**
 * `GET /api/account/export` (spec §7): everything stored about the user, for them to see and keep.
 * Times are ISO 8601 strings, dates `YYYY-MM-DD`. It cannot be imported in v1.
 */
export const accountExportSchema = z.object({
  format: z.literal('ember-account'),
  version: z.literal(1),
  exportedAt: z.string(),
  profile: z.object({
    email: z.string(),
    displayName: z.string(),
    timezone: z.string(),
    emailVerified: z.boolean(),
    createdAt: z.string(),
  }),
  /** Every food, archived ones included. */
  foods: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      note: z.string().nullable(),
      baseUnit: z.enum(['g', 'ml']),
      per100: nutrients,
      pieceSize: z.number().nullable(),
      pieceLabel: z.string().nullable(),
      defaultUnit: z.enum(['g', 'ml', 'piece']),
      archivedAt: z.string().nullable(),
      lastUsedAt: z.string().nullable(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  /** Every recipe, archived ones included. A null `cookedWeightG` means "sum of ingredients". */
  recipes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      note: z.string().nullable(),
      servings: z.number(),
      cookedWeightG: z.number().nullable(),
      defaultUnit: z.enum(['g', 'serving']),
      ingredients: z.array(
        z.object({
          foodId: z.string(),
          foodName: z.string(),
          quantity: z.number(),
          unit: z.enum(['g', 'ml', 'piece']),
        }),
      ),
      archivedAt: z.string().nullable(),
      lastUsedAt: z.string().nullable(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  /** Every log entry with the nutrition it copied when logged; by date, meal and position. */
  entries: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      meal: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACKS']),
      position: z.number().int(),
      entryType: z.enum(['FOOD', 'RECIPE', 'QUICK']),
      foodId: z.string().nullable(),
      name: z.string(),
      quantity: z.number().nullable(),
      unit: z.enum(['g', 'ml', 'piece', 'serving']).nullable(),
      baseAmount: z.number().nullable(),
      snapshot: z
        .object({
          baseUnit: z.enum(['g', 'ml']),
          per100: nutrients,
          pieceSize: z.number().nullable(),
          pieceLabel: z.string().nullable(),
          servingSize: z.number().nullable(),
        })
        .nullable(),
      totals: nutrients,
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  /** Every goal record, oldest effective date first. */
  goals: z.array(
    z.object({
      effectiveFrom: z.string(),
      calories: z.number().int(),
      protein: z.number().int(),
      carbs: z.number().int(),
      fat: z.number().int(),
      createdAt: z.string(),
    }),
  ),
});
export type AccountExport = z.infer<typeof accountExportSchema>;
