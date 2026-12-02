import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LIMITS } from '@ember/shared';
import { SessionService } from '../auth/session.service.js';
import { TokenService } from '../auth/token.service.js';
import { UsersRepository } from '../users/users.repository.js';

const DAY_MS = 86_400_000;

export interface CleanupResult {
  sessions: number;
  tokens: number;
  unverifiedUsers: number;
}

/** Daily housekeeping (spec §9). */
@Injectable()
export class CleanupJob {
  private readonly logger = new Logger(CleanupJob.name);

  constructor(
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly users: UsersRepository,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'cleanup' })
  async run(now: Date = new Date()): Promise<CleanupResult> {
    const cutoff = new Date(now.getTime() - LIMITS.auth.unverifiedAccountDays * DAY_MS);
    const result: CleanupResult = {
      sessions: await this.sessions.deleteExpired(),
      tokens: await this.tokens.deleteCreatedBefore(cutoff),
      // Frees email addresses that were mistyped or registered by someone else.
      unverifiedUsers: await this.users.deleteUnverifiedCreatedBefore(cutoff),
    };
    this.logger.log(result, 'Cleanup finished');
    return result;
  }
}
