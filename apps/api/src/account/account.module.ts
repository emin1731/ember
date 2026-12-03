import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EntriesModule } from '../entries/entries.module.js';
import { FoodsModule } from '../foods/foods.module.js';
import { GoalsModule } from '../goals/goals.module.js';
import { UsersModule } from '../users/users.module.js';
import { AccountExportService } from './account-export.service.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';

@Module({
  imports: [AuthModule, UsersModule, FoodsModule, EntriesModule, GoalsModule],
  controllers: [AccountController],
  providers: [AccountService, AccountExportService],
})
export class AccountModule {}
