import { Injectable } from '@nestjs/common';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';
import { AppConfig } from '../config/app-config.js';

/**
 * The session cookie (spec §9): `__Host-ember_session` in production (requires Secure, Path=/ and
 * no Domain, so no subdomain can set or read it), `ember_session` in development and tests.
 */
@Injectable()
export class SessionCookie {
  readonly name: string;
  private readonly options: CookieOptions;

  constructor(config: AppConfig) {
    this.name = config.isProduction ? '__Host-ember_session' : 'ember_session';
    this.options = {
      httpOnly: true,
      secure: config.isProduction,
      sameSite: 'lax',
      path: '/',
    };
  }

  read(req: Request): string | undefined {
    const header = req.headers.cookie;
    if (!header) return undefined;
    return parseCookie(header)[this.name] || undefined;
  }

  set(res: Response, token: string, expiresAt: Date): void {
    res.cookie(this.name, token, { ...this.options, maxAge: expiresAt.getTime() - Date.now() });
  }

  clear(res: Response): void {
    res.clearCookie(this.name, this.options);
  }
}
