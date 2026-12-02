import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { problems } from '../common/problems.js';
import { AppConfig } from '../config/app-config.js';
import { LIMIT_RULES, RATE_LIMIT_RULES, type RateLimitRule } from './rate-limit.js';
import { RateLimitStore } from './rate-limit.store.js';

/** Global guard, runs last: applies the endpoint's @RateLimit rules, or the default limit. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly multiplier: number;

  constructor(
    private readonly reflector: Reflector,
    private readonly store: RateLimitStore,
    config: AppConfig,
  ) {
    this.multiplier = config.get('RATE_LIMIT_MULTIPLIER');
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const rules =
      this.reflector.getAllAndOverride<RateLimitRule[]>(RATE_LIMIT_RULES, [
        context.getHandler(),
        context.getClass(),
      ]) ?? LIMIT_RULES.default;

    let retryAfterMs = 0;
    for (const rule of rules) {
      const key = rule.key(req);
      if (key === undefined) continue;
      const result = this.store.hit(
        `${rule.name}:${key}`,
        Math.ceil(rule.limit * this.multiplier),
        rule.windowMs,
      );
      if (!result.allowed) retryAfterMs = Math.max(retryAfterMs, result.retryAfterMs);
    }

    if (retryAfterMs > 0) throw problems.rateLimited(Math.ceil(retryAfterMs / 1000));
    return true;
  }
}
