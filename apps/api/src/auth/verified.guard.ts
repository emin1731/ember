import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ALLOW_UNVERIFIED, IS_PUBLIC } from '../common/decorators.js';
import { problems } from '../common/problems.js';

/** Global guard: users who have not verified their email may only call @AllowUnverified() endpoints. */
@Injectable()
export class VerifiedGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    if (this.reflector.getAllAndOverride<boolean>(ALLOW_UNVERIFIED, targets)) return true;

    const user = context.switchToHttp().getRequest<Request>().auth?.user;
    if (user && !user.emailVerified) throw problems.emailNotVerified();
    return true;
  }
}
