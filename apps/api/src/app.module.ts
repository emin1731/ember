import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AccountModule } from './account/account.module.js';
import { AuthModule } from './auth/auth.module.js';
import { SessionGuard } from './auth/session.guard.js';
import { VerifiedGuard } from './auth/verified.guard.js';
import { AppConfig } from './config/app-config.js';
import { AppConfigModule } from './config/config.module.js';
import { CsrfGuard } from './common/csrf.guard.js';
import { loggerParams } from './common/logger.js';
import { ProblemDetailsFilter } from './common/problem-details.filter.js';
import { ZodValidationPipe } from './common/zod.js';
import { DbModule } from './db/db.module.js';
import { EntriesModule } from './entries/entries.module.js';
import { FoodsModule } from './foods/foods.module.js';
import { GoalsModule } from './goals/goals.module.js';
import { HealthModule } from './health/health.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { MailModule } from './mail/mail.module.js';
import { RateLimitGuard } from './rate-limit/rate-limit.guard.js';
import { RateLimitModule } from './rate-limit/rate-limit.module.js';
import { StatsModule } from './stats/stats.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) =>
        loggerParams({ NODE_ENV: config.get('NODE_ENV'), LOG_LEVEL: config.get('LOG_LEVEL') }),
    }),
    DbModule,
    HealthModule,
    MailModule,
    RateLimitModule,
    AuthModule,
    AccountModule,
    FoodsModule,
    EntriesModule,
    GoalsModule,
    StatsModule,
    JobsModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    // Global guards run in the order they are listed: who is asking, may they, is the request
    // same-origin, and are they within their rate limits.
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: VerifiedGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
})
export class AppModule {}
