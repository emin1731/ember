import { Controller, Get, Query } from '@nestjs/common';
import type { StatsResponse } from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { StatsQueryDto } from './stats.dto.js';
import { StatsService } from './stats.service.js';

@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get()
  get(@CurrentUser() user: AuthUser, @Query() query: StatsQueryDto): Promise<StatsResponse> {
    return this.stats.get(user, query);
  }
}
