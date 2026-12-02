import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { DayResponse, EntryResponse } from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DateParamPipe } from '../common/date-param.pipe.js';
import { CreateEntryDto, QuickEntryDto } from './entries.dto.js';
import { EntriesService } from './entries.service.js';

@Controller('entries')
export class EntriesController {
  constructor(private readonly entries: EntriesService) {}

  @Get('day/:date')
  day(
    @CurrentUser() user: AuthUser,
    @Param('date', DateParamPipe) date: string,
  ): Promise<DayResponse> {
    return this.entries.day(user, date);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CreateEntryDto): Promise<EntryResponse> {
    return this.entries.create(user, body);
  }

  @Post('quick')
  createQuick(@CurrentUser() user: AuthUser, @Body() body: QuickEntryDto): Promise<EntryResponse> {
    return this.entries.createQuick(user, body);
  }
}
