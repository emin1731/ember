import { Module } from '@nestjs/common';
import { FoodsRepository } from './foods.repository.js';
import { FoodsService } from './foods.service.js';

@Module({
  providers: [FoodsService, FoodsRepository],
  exports: [FoodsService, FoodsRepository],
})
export class FoodsModule {}
