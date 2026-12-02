import { quickEntryFieldsSchema, type QuickEntryFields } from '@ember/shared';
import { z } from 'zod';
import { parseDecimal } from './food-form';

export interface QuickFormValues {
  name: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

export const emptyQuickForm = (): QuickFormValues => ({
  name: '',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
});

/** Quick-add form text → the fields the API validates (blank macros become 0). */
export const quickFormSchema = z
  .object({
    name: z.string(),
    calories: z.string(),
    protein: z.string(),
    carbs: z.string(),
    fat: z.string(),
  })
  .transform((v, ctx): QuickEntryFields => {
    const result = quickEntryFieldsSchema.safeParse({
      name: v.name,
      calories: parseDecimal(v.calories),
      protein: parseDecimal(v.protein),
      carbs: parseDecimal(v.carbs),
      fat: parseDecimal(v.fat),
    });
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
    }
    return z.NEVER;
  });
