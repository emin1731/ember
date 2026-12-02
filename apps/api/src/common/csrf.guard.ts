import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfig } from '../config/app-config.js';
import { problems } from './problems.js';

export const CSRF_HEADER = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'ember';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF protection (spec §6): every state-changing request must carry `X-Requested-With: ember`.
 * Browsers only let other sites send that header after a CORS preflight, and the API never allows
 * CORS. As a second check, `Origin` and `Sec-Fetch-Site`, when the browser sends them, must say the
 * request comes from our own origin.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;

    const origin = req.headers.origin;
    const fetchSite = req.headers['sec-fetch-site'];
    const sameOrigin =
      req.headers[CSRF_HEADER] === CSRF_HEADER_VALUE &&
      (origin === undefined || origin === this.config.get('APP_BASE_URL')) &&
      (fetchSite === undefined || fetchSite === 'same-origin');

    if (!sameOrigin) throw problems.csrf();
    return true;
  }
}
