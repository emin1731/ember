import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import type { HealthResponse } from '@ember/shared';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthCheckService) {}

  /** Public liveness and readiness check. Returns 503 when a dependency is down. */
  @Get()
  @HealthCheck()
  async check(): Promise<HealthResponse> {
    await this.health.check([]);
    return { status: 'ok' };
  }
}
