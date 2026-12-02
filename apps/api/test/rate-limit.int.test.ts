import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Public } from '../src/common/decorators.js';
import { per, RateLimit } from '../src/rate-limit/rate-limit.js';
import { RateLimitStore } from '../src/rate-limit/rate-limit.store.js';
import { createTestApp } from './setup/app.js';

@Public()
@Controller('limit-test')
class LimitTestController {
  @Post('by-ip')
  @HttpCode(204)
  @RateLimit({ name: 'test:ip', limit: 2, windowMs: 60_000, key: per.ip })
  byIp() {}

  @Post('by-email')
  @HttpCode(204)
  @RateLimit({ name: 'test:email', limit: 1, windowMs: 60_000, key: per.email })
  byEmail() {}

  @Get('default')
  default() {
    return {};
  }
}

let app: NestExpressApplication;

const post = (path: string, ip: string, body: object = {}) =>
  request(app.getHttpServer())
    .post(`/api/limit-test/${path}`)
    .set('X-Requested-With', 'ember')
    .set('X-Forwarded-For', ip)
    .send(body);

beforeAll(async () => {
  app = await createTestApp([LimitTestController]);
});
afterAll(async () => {
  await app.close();
});
beforeEach(() => {
  app.get(RateLimitStore).reset();
});

describe('RateLimitGuard', () => {
  it('returns 429 with Retry-After once the limit is used up', async () => {
    await post('by-ip', '203.0.113.1').expect(204);
    await post('by-ip', '203.0.113.1').expect(204);
    const res = await post('by-ip', '203.0.113.1').expect(429);
    expect(res.body.type).toBe('/problems/rate-limited');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(60);
  });

  it('counts each client IP from X-Forwarded-For (one trusted proxy) separately', async () => {
    await post('by-ip', '203.0.113.1').expect(204);
    await post('by-ip', '203.0.113.1').expect(204);
    await post('by-ip', '203.0.113.2').expect(204);
  });

  it('cannot be bypassed by prepending fake addresses to X-Forwarded-For', async () => {
    await post('by-ip', '203.0.113.9').expect(204);
    await post('by-ip', '1.1.1.1, 203.0.113.9').expect(204);
    await post('by-ip', '2.2.2.2, 203.0.113.9').expect(429);
  });

  it('keys on the normalized email in the body', async () => {
    await post('by-email', '203.0.113.1', { email: 'Ann@Example.com' }).expect(204);
    await post('by-email', '203.0.113.5', { email: ' ann@example.com' }).expect(429);
    await post('by-email', '203.0.113.5', { email: 'bob@example.com' }).expect(204);
  });

  it('applies the default limit to endpoints without rules', async () => {
    const get = () =>
      request(app.getHttpServer())
        .get('/api/limit-test/default')
        .set('X-Forwarded-For', '198.51.100.7');
    for (let i = 0; i < 300; i += 1) await get().expect(200);
    await get().expect(429);
  });
});
