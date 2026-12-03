import '../zod-setup.js';
import { z } from 'zod';
import { diffDays, isIsoDate } from '../dates.js';
import { LIMITS } from '../limits.js';
import { isoDateSchema } from './entries.js';

/** `GET /api/stats?from&to`: both dates included, at most 366 days (spec §6.6). */
export const statsQuerySchema = z
  .strictObject({ from: isoDateSchema, to: isoDateSchema })
  .superRefine(({ from, to }, ctx) => {
    if (!isIsoDate(from) || !isIsoDate(to)) return;
    const days = diffDays(from, to) + 1;
    if (days < 1) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'The end date is before the start' });
    } else if (days > LIMITS.stats.maxRangeDays) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: `Choose at most ${LIMITS.stats.maxRangeDays} days`,
      });
    }
  });
export type StatsQuery = z.infer<typeof statsQuerySchema>;

const nutrients = z.object({
  calories: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
});

export const statsDaySchema = nutrients.extend({
  date: z.string(),
  /** The calories goal in effect on the day, or null before the first goal. */
  goalCalories: z.number().nullable(),
  /** At least one entry, quick adds included. */
  logged: z.boolean(),
});
export type StatsDay = z.infer<typeof statsDaySchema>;

/** Spec §3.7 definitions; averages are rounded to 1 decimal. */
export const statsResponseSchema = z.object({
  from: z.string(),
  to: z.string(),
  days: z.array(statsDaySchema),
  /** Over logged days; null when no day is logged. */
  averages: nutrients.nullable(),
  /** Over logged days with a goal; null when there are none. */
  averageGoal: nutrients.nullable(),
  daysLogged: z.number().int(),
  /** Logged days with a goal: the total that `daysWithinGoal` is out of. */
  daysWithGoal: z.number().int(),
  /** Logged days with a goal and calories within ±10% of it. */
  daysWithinGoal: z.number().int(),
});
export type StatsResponse = z.infer<typeof statsResponseSchema>;
