import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Public } from '../src/common/decorators.js';
import { createTestApp } from './setup/app.js';

@Public()
@Controller('csrf-test')
class CsrfTestController {
  @Get()
  read() {
    return { ok: true };
  }

  @Post()
  @HttpCode(204)
  write() {}
}

describe('CSRF guard', () => {
  let app: NestExpressApplication;
  const post = () => request(app.getHttpServer()).post('/api/csrf-test');

  beforeAll(async () => {
    app = await createTestApp([CsrfTestController]);
  });
  afterAll(async () => {
    await app.close();
  });

  it('lets safe methods through without the header', async () => {
    await request(app.getHttpServer()).get('/api/csrf-test').expect(200);
  });

  it('rejects a state-changing request without the custom header', async () => {
    const res = await post().expect(403);
    expect(res.body).toMatchObject({ type: '/problems/csrf', status: 403 });
  });

  it('rejects the wrong header value', async () => {
    await post().set('X-Requested-With', 'XMLHttpRequest').expect(403);
  });

  it('rejects a foreign Origin even with the header', async () => {
    await post().set('X-Requested-With', 'ember').set('Origin', 'https://evil.example').expect(403);
  });

  it('rejects cross-site fetch metadata', async () => {
    await post().set('X-Requested-With', 'ember').set('Sec-Fetch-Site', 'cross-site').expect(403);
  });

  it('accepts a same-origin request', async () => {
    await post()
      .set('X-Requested-With', 'ember')
      .set('Origin', 'http://localhost:3000')
      .set('Sec-Fetch-Site', 'same-origin')
      .expect(204);
  });

  it('accepts the header alone (non-browser clients send no Origin)', async () => {
    await post().set('X-Requested-With', 'ember').expect(204);
  });
});
