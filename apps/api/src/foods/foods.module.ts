import { Module } from '@nestjs/common';
import { ImportExportController } from '../import-export/import-export.controller.js';
import { ImportService } from '../import-export/import.service.js';
import { FoodsController } from './foods.controller.js';
import { FoodsRepository } from './foods.repository.js';
import { FoodsService } from './foods.service.js';
import { RecipesService } from './recipes.service.js';

@Module({
  // Import/export first: its fixed paths must win over FoodsController's `:id` routes.
  controllers: [ImportExportController, FoodsController],
  providers: [FoodsService, FoodsRepository, RecipesService, ImportService],
  exports: [FoodsService, FoodsRepository, RecipesService],
})
export class FoodsModule {}
