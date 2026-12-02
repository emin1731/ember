import { Module } from '@nestjs/common';
import { FoodsController } from './foods.controller.js';
import { FoodsRepository } from './foods.repository.js';
import { FoodsService } from './foods.service.js';
import { RecipesService } from './recipes.service.js';

@Module({
  controllers: [FoodsController],
  providers: [FoodsService, FoodsRepository, RecipesService],
  exports: [FoodsService, FoodsRepository, RecipesService],
})
export class FoodsModule {}
