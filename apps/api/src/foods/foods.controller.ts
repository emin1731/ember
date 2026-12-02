import { Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import {
  foodOrRecipeRequestSchema,
  type FoodListResponse,
  type FoodOrRecipeRequest,
  type FoodRecentResponse,
  type FoodResponse,
  type RecipeDetailResponse,
} from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { IdParamPipe } from '../common/id-param.pipe.js';
import { ZodBody } from '../common/zod.js';
import { FoodListQueryDto, FoodRecentQueryDto } from './foods.dto.js';
import { FoodsService } from './foods.service.js';

@Controller('foods')
export class FoodsController {
  constructor(private readonly foods: FoodsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: FoodListQueryDto): Promise<FoodListResponse> {
    return this.foods.list(user, query);
  }

  /** Declared before `:id` so "recent" is not taken for an id. */
  @Get('recent')
  recent(
    @CurrentUser() user: AuthUser,
    @Query() query: FoodRecentQueryDto,
  ): Promise<FoodRecentResponse> {
    return this.foods.recent(user, query.limit);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', IdParamPipe) id: string,
  ): Promise<FoodResponse | RecipeDetailResponse> {
    return this.foods.get(user, id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @ZodBody(foodOrRecipeRequestSchema) body: FoodOrRecipeRequest,
  ): Promise<FoodResponse | RecipeDetailResponse> {
    return this.foods.create(user, body);
  }

  @Put(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', IdParamPipe) id: string,
    @ZodBody(foodOrRecipeRequestSchema) body: FoodOrRecipeRequest,
  ): Promise<FoodResponse | RecipeDetailResponse> {
    return this.foods.update(user, id, body);
  }

  /** Archives; the food stays in history and in existing recipes. */
  @Delete(':id')
  @HttpCode(204)
  async archive(
    @CurrentUser() user: AuthUser,
    @Param('id', IdParamPipe) id: string,
  ): Promise<void> {
    await this.foods.archive(user, id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(
    @CurrentUser() user: AuthUser,
    @Param('id', IdParamPipe) id: string,
  ): Promise<FoodResponse> {
    return this.foods.restore(user, id);
  }
}
