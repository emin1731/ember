import { Body, Controller, Post } from '@nestjs/common';
import type { EntryResponse } from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { CreateEntryDto, QuickEntryDto } from './entries.dto.js';
import { EntriesService } from './entries.service.js';

@Controller('entries')
export class EntriesController {
  constructor(private readonly entries: EntriesService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CreateEntryDto): Promise<EntryResponse> {
    return this.entries.create(user, body);
  }

  @Post('quick')
  createQuick(@CurrentUser() user: AuthUser, @Body() body: QuickEntryDto): Promise<EntryResponse> {
    return this.entries.createQuick(user, body);
  }
}
