import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';

/** Supertest helpers that send the CSRF header like the web app does. */
export function api(app: NestExpressApplication) {
  const server = app.getHttpServer();
  const withHeaders = (req: request.Test, cookie?: string) => {
    req.set('X-Requested-With', 'ember');
    return cookie ? req.set('Cookie', cookie) : req;
  };
  return {
    get: (path: string, cookie?: string) => withHeaders(request(server).get(`/api${path}`), cookie),
    post: (path: string, body?: object, cookie?: string) =>
      withHeaders(request(server).post(`/api${path}`), cookie).send(body),
    put: (path: string, body?: object, cookie?: string) =>
      withHeaders(request(server).put(`/api${path}`), cookie).send(body),
    patch: (path: string, body?: object, cookie?: string) =>
      withHeaders(request(server).patch(`/api${path}`), cookie).send(body),
    delete: (path: string, body?: object, cookie?: string) =>
      withHeaders(request(server).delete(`/api${path}`), cookie).send(body),
  };
}

/** The `name=value` part of a Set-Cookie header, for sending the cookie back. */
export function cookieFrom(setCookie: string[] | string | undefined): string {
  const first = (Array.isArray(setCookie) ? setCookie : [setCookie ?? ''])[0] ?? '';
  return first.split(';')[0]!;
}
