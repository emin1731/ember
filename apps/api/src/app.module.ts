import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AuthModule } from './auth/auth.module.js';
import { AppConfig } from './config/app-config.js';
import { AppConfigModule } from './config/config.module.js';
import { CsrfGuard } from './common/csrf.guard.js';
import { loggerParams } from './common/logger.js';
import { ProblemDetailsFilter } from './common/problem-details.filter.js';
import { ZodValidationPipe } from './common/zod.js';
import { DbModule } from './db/db.module.js';
import { HealthModule } from './health/health.module.js';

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
    AuthModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    // Global guards run in the order they are listed. Final order once M2 lands:
    // SessionGuard → VerifiedGuard → CsrfGuard → ThrottlerGuard.
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AppModule {}
