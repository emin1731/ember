import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { IS_PUBLIC } from '../common/decorators.js';
import { problems } from '../common/problems.js';
import { SessionCookie } from './session-cookie.js';
import { SessionService } from './session.service.js';

/**
 * Global guard: loads the session from the cookie and attaches it as `req.auth`. Endpoints need a
 * valid session unless marked @Public(); public endpoints still see the session if there is one.
 * An unknown or expired cookie is cleared.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly cookie: SessionCookie,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);

    const token = this.cookie.read(req);
    if (token) {
      const session = await this.sessions.authenticate(token);
      if (session) {
        req.auth = session.context;
        if (session.extendedUntil) this.cookie.set(res, token, session.extendedUntil);
      } else {
        this.cookie.clear(res);
      }
    }

    if (!isPublic && !req.auth) throw problems.unauthenticated();
    return true;
  }
}
