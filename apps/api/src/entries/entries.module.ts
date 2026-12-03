import { Module } from '@nestjs/common';
import { FoodsModule } from '../foods/foods.module.js';
import { GoalsModule } from '../goals/goals.module.js';
import { EntriesController } from './entries.controller.js';
import { EntriesRepository } from './entries.repository.js';
import { EntriesService } from './entries.service.js';

@Module({
  imports: [FoodsModule, GoalsModule],
  controllers: [EntriesController],
  providers: [EntriesService, EntriesRepository],
  exports: [EntriesRepository],
})
export class EntriesModule {}
