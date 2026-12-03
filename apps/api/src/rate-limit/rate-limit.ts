import { SetMetadata } from '@nestjs/common';
import type { Request } from 'express';

export interface RateLimitRule {
  /** Identifies the counter; endpoints that share a rule name share counters. */
  name: string;
  limit: number;
  windowMs: number;
  /** What the limit is counted per. Returning undefined skips the rule for this request. */
  key: (req: Request) => string | undefined;
}

export const RATE_LIMIT_RULES = 'ember:rateLimitRules';

/** Replaces the default limit (300/min) with the given rules for an endpoint. */
export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_RULES, rules);

function bodyEmail(req: Request): string | undefined {
  const email: unknown = (req.body as Record<string, unknown> | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : undefined;
}

/** Key functions. `req.ip` is the client address taken from Caddy's X-Forwarded-For. */
export const per = {
  ip: (req: Request) => req.ip,
  email: (req: Request) => bodyEmail(req),
  ipAndEmail: (req: Request) => {
    const email = bodyEmail(req);
    return email ? `${req.ip}|${email}` : undefined;
  },
  user: (req: Request) => req.auth?.user.id,
  userOrIp: (req: Request) => (req.auth ? `user:${req.auth.user.id}` : `ip:${req.ip}`),
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const rule = (
  name: string,
  limit: number,
  windowMs: number,
  key: RateLimitRule['key'],
): RateLimitRule => ({ name, limit, windowMs, key });

/** Spec §9 rate limits. */
export const LIMIT_RULES = {
  login: [
    rule('login:ip+email', 5, 15 * MINUTE, per.ipAndEmail),
    rule('login:ip', 20, 15 * MINUTE, per.ip),
  ],
  register: [rule('register:ip', 5, HOUR, per.ip), rule('register:email', 3, DAY, per.email)],
  forgotPassword: [
    rule('forgot-password:email', 3, HOUR, per.email),
    rule('forgot-password:ip', 10, HOUR, per.ip),
  ],
  resendVerification: [rule('resend-verification:user', 3, HOUR, per.user)],
  /** verify-email, reset-password and email/confirm share one counter. */
  tokenLinks: [rule('token-links:ip', 20, HOUR, per.ip)],
  changeEmail: [rule('change-email:user', 3, HOUR, per.user)],
  /** Endpoints that check the current password: password change, account deletion. */
  passwordConfirm: [rule('password-confirm:user', 10, 15 * MINUTE, per.user)],
  importPreview: [rule('import-preview:user', 30, HOUR, per.user)],
  importCommit: [rule('import:user', 10, HOUR, per.user)],
  accountExport: [rule('account-export:user', 5, HOUR, per.user)],
  default: [rule('default', 300, MINUTE, per.userOrIp)],
} satisfies Record<string, RateLimitRule[]>;
