import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { DayResponse, EntryListResponse, EntryResponse } from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DateParamPipe } from '../common/date-param.pipe.js';
import { IdParamPipe } from '../common/id-param.pipe.js';
import { CopyEntriesDto, CreateEntryDto, QuickEntryDto, UpdateEntryDto } from './entries.dto.js';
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

  @Post('copy')
  copy(@CurrentUser() user: AuthUser, @Body() body: CopyEntriesDto): Promise<EntryListResponse> {
    return this.entries.copy(user, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', IdParamPipe) id: string,
    @Body() body: UpdateEntryDto,
  ): Promise<EntryResponse> {
    return this.entries.update(user, id, body);
  }

  /** Hard delete. The web app delays this call for its undo (spec §8.3). */
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', IdParamPipe) id: string): Promise<void> {
    await this.entries.remove(user, id);
  }
}
