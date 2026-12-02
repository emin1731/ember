import { Module } from '@nestjs/common';
import { FoodsController } from './foods.controller.js';
import { FoodsRepository } from './foods.repository.js';
import { FoodsService } from './foods.service.js';

@Module({
  controllers: [FoodsController],
  providers: [FoodsService, FoodsRepository],
  exports: [FoodsService, FoodsRepository],
})
export class FoodsModule {}
