import { Body, Controller, Delete, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import type { CurrentGoalResponse, GoalListResponse, GoalResponse } from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { IdParamPipe } from '../common/id-param.pipe.js';
import { CurrentGoalQueryDto, GoalRequestDto } from './goals.dto.js';
import { GoalsService } from './goals.service.js';

@Controller('goals')
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<GoalListResponse> {
    return this.goals.list(user);
  }

  @Get('current')
  current(
    @CurrentUser() user: AuthUser,
    @Query() query: CurrentGoalQueryDto,
  ): Promise<CurrentGoalResponse> {
    return this.goals.current(user, query.date);
  }

  /** Creates or replaces the record for its effective date. */
  @Put()
  save(@CurrentUser() user: AuthUser, @Body() body: GoalRequestDto): Promise<GoalResponse> {
    return this.goals.save(user, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', IdParamPipe) id: string): Promise<void> {
    await this.goals.remove(user, id);
  }
}
