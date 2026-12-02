import '../zod-setup.js';
import { z } from 'zod';

/** Problem `type` values from spec §6. The frontend switches on these. */
export const PROBLEM_TYPES = {
  validation: '/problems/validation',
  invalidToken: '/problems/invalid-token',
  unauthenticated: '/problems/unauthenticated',
  invalidCredentials: '/problems/invalid-credentials',
  emailNotVerified: '/problems/email-not-verified',
  csrf: '/problems/csrf',
  notFound: '/problems/not-found',
  duplicateName: '/problems/duplicate-name',
  foodInUse: '/problems/food-in-use',
  foodArchived: '/problems/food-archived',
  limitReached: '/problems/limit-reached',
  payloadTooLarge: '/problems/payload-too-large',
  rateLimited: '/problems/rate-limited',
  internal: '/problems/internal',
} as const;

export type ProblemType = (typeof PROBLEM_TYPES)[keyof typeof PROBLEM_TYPES];

export const fieldErrorSchema = z.object({
  field: z.string(),
  message: z.string(),
});
export type FieldError = z.infer<typeof fieldErrorSchema>;

/** RFC 9457 problem details. Extra members (e.g. `recipes` on food-in-use) are allowed. */
export const problemDetailsSchema = z.looseObject({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  errors: z.array(fieldErrorSchema).optional(),
});
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
