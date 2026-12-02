import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import type { HealthResponse } from '@ember/shared';
import { Public } from '../common/decorators.js';
import { DatabaseHealthIndicator } from './database.health.js';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseHealthIndicator,
  ) {}

  /** Public readiness check. Returns 503 when the database does not answer. */
  @Get()
  @Public()
  @HealthCheck()
  async check(): Promise<HealthResponse> {
    await this.health.check([() => this.database.isHealthy()]);
    return { status: 'ok' };
  }
}
