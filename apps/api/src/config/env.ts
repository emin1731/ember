import { z } from 'zod';

/** Environment variables, validated at startup. The API refuses to start on missing or bad values. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Public origin of the app, e.g. https://ember.example.com. Used for CSRF checks and email links. */
  APP_BASE_URL: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
  MAIL_HOST: z.string().min(1),
  MAIL_PORT: z.coerce.number().int().positive(),
  MAIL_USERNAME: z.string().default(''),
  MAIL_PASSWORD: z.string().default(''),
  MAIL_FROM: z.string().min(1),
  /**
   * `required`: new accounts confirm their email before using the app (spec §3.1).
   * `off`: any valid email is enough; accounts are verified on registration (and on login, for
   * accounts made while it was required). Off until an email provider is set up.
   */
  EMAIL_VERIFICATION: z.enum(['required', 'off']).default('off'),
  /** Scales every rate limit; only raised for end-to-end test runs. */
  RATE_LIMIT_MULTIPLIER: z.coerce.number().positive().default(1),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
