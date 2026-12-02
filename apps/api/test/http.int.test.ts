import { Body, Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createZodDto } from '../src/common/zod.js';
import { createTestApp } from './setup/app.js';

class EchoDto extends createZodDto(
  z.strictObject({ name: z.string().min(1), amount: z.number().positive() }),
) {}

@Controller('test')
class TestController {
  @Post('echo')
  echo(@Body() body: EchoDto): EchoDto {
    return body;
  }

  @Get('boom')
  boom(): never {
    throw new Error('secret internals');
  }
}

const json = { 'Content-Type': 'application/json', 'X-Requested-With': 'ember' };

describe('HTTP foundation', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp([TestController]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves the health check under /api', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('sets a locked-down CSP on API responses', async () => {
    const res = await request(app.getHttpServer()).get('/api/health');
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'none';frame-ancestors 'none'",
    );
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('renders unknown routes as a not-found problem', async () => {
    const res = await request(app.getHttpServer()).get('/api/nope').expect(404);
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.body).toMatchObject({ type: '/problems/not-found', status: 404 });
  });

  it('validates bodies against the shared schema and lists field errors', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/test/echo')
      .set(json)
      .send({ name: '', amount: -1, extra: true })
      .expect(400);
    expect(res.body.type).toBe('/problems/validation');
    const fields = res.body.errors.map((e: { field: string }) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'amount']));
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3); // unknown key `extra` is rejected too
  });

  it('passes valid bodies through', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/test/echo')
      .set(json)
      .send({ name: 'Egg', amount: 2 })
      .expect(201);
    expect(res.body).toEqual({ name: 'Egg', amount: 2 });
  });

  it('rejects malformed JSON with a validation problem', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/test/echo')
      .set(json)
      .send('{"name":')
      .expect(400);
    expect(res.body.type).toBe('/problems/validation');
  });

  it('rejects bodies over 1 MB with a payload-too-large problem', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/test/echo')
      .set(json)
      .send({ name: 'x'.repeat(2 * 1024 * 1024), amount: 1 })
      .expect(413);
    expect(res.body).toMatchObject({ type: '/problems/payload-too-large', status: 413 });
  });

  it('hides internal error details', async () => {
    const res = await request(app.getHttpServer()).get('/api/test/boom').expect(500);
    expect(res.body).toMatchObject({ type: '/problems/internal', status: 500 });
    expect(JSON.stringify(res.body)).not.toContain('secret internals');
  });
});
