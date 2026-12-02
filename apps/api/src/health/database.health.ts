import { Inject, Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import type pg from 'pg';
import { PG_POOL } from '../db/db.module.js';

const TIMEOUT_MS = 2_000;

@Injectable()
export class DatabaseHealthIndicator {
  constructor(
    @Inject(PG_POOL) private readonly pool: pg.Pool,
    private readonly indicator: HealthIndicatorService,
  ) {}

  async isHealthy(key = 'database') {
    const check = this.indicator.check(key);
    try {
      await Promise.race([
        this.pool.query('SELECT 1'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)),
      ]);
      return check.up();
    } catch {
      return check.down();
    }
  }
}
