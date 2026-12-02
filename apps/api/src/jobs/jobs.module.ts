import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { CleanupJob } from './cleanup.job.js';

@Module({
  imports: [ScheduleModule.forRoot(), AuthModule, UsersModule],
  providers: [CleanupJob],
})
export class JobsModule {}
