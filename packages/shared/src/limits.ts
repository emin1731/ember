/**
 * Every validation limit from spec §4.1, in one place.
 * Zod schemas and API services read limits from here; never hard-code them elsewhere.
 */
export const LIMITS = {
  email: { maxLength: 254 },
  password: { minLength: 10, maxLength: 128 },
  displayName: { minLength: 1, maxLength: 60 },
  timezone: { maxLength: 64 },

  food: {
    nameMaxLength: 100,
    noteMaxLength: 200,
    valueDecimals: 2,
    caloriesPer100Max: 1000,
    /** Each macro per 100 g (base unit `g`). */
    macroPer100MaxG: 100,
    /** Each macro per 100 ml (base unit `ml`). */
    macroPer100MaxMl: 200,
    /** Protein + carbs + fat per 100 g, `g` foods only (1 g tolerance for label rounding). */
    macroSumPer100GMax: 101,
    pieceSizeMax: 10_000,
    pieceLabelMaxLength: 30,
    /** Warn in the food form when entered kcal differs from 4/4/9 kcal by more than this ratio. */
    caloriesMismatchWarnRatio: 0.15,
  },

  recipe: {
    ingredientsMin: 1,
    ingredientsMax: 50,
    servingsMax: 100,
    cookedWeightMaxG: 100_000,
  },

  entry: {
    quantityDecimals: 3,
    baseAmountMax: 100_000,
    perDayMax: 100,
  },

  quickAdd: {
    labelMaxLength: 100,
    caloriesMax: 10_000,
    macroMax: 1_000,
  },

  goals: {
    calories: { min: 500, max: 10_000 },
    protein: { min: 0, max: 1_000 },
    carbs: { min: 0, max: 2_000 },
    fat: { min: 0, max: 1_000 },
  },

  dates: {
    min: '2000-01-01',
    maxDaysAhead: 365,
  },

  perUser: {
    activeFoodsMax: 5_000,
  },

  import: {
    maxBytes: 1_048_576,
    foodsMin: 1,
    foodsMax: 1_000,
  },

  stats: {
    maxRangeDays: 366,
    withinGoalRatio: 0.1,
  },

  pagination: { defaultSize: 20, maxSize: 100 },
  recent: { defaultLimit: 10, maxLimit: 20 },

  auth: {
    sessionDays: 30,
    verifyEmailTokenHours: 24,
    resetPasswordTokenHours: 1,
    changeEmailTokenHours: 24,
    unverifiedAccountDays: 7,
  },
} as const;
