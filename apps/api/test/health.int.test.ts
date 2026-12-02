import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { PG_POOL } from '../src/db/db.tokens.js';
import { createPool } from '../src/db/pg.js';
import { createTestApp } from './setup/app.js';

describe('GET /api/health', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it('is ok when the database answers', async () => {
    app = await createTestApp();
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('returns 503 problem details when the database is down', async () => {
    app = await createTestApp([], (builder) =>
      builder.overrideProvider(PG_POOL).useValue(createPool('postgres://x:x@127.0.0.1:1/none', 1)),
    );
    const res = await request(app.getHttpServer()).get('/api/health').expect(503);
    expect(res.body).toMatchObject({ status: 503, title: 'Service unavailable' });
  });
});
