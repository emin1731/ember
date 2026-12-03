import { Controller, Get, HttpCode, Post, Query, Res } from '@nestjs/common';
import {
  importFileSchema,
  type FoodExportFile,
  type ImportFile,
  type ImportPreviewResponse,
  type ImportResult,
} from '@ember/shared';
import type { AuthUser } from '../auth/auth.types.js';
import type { Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { sendAsDownload } from '../common/download.js';
import { ZodBody } from '../common/zod.js';
import { LIMIT_RULES, RateLimit } from '../rate-limit/rate-limit.js';
import { ImportQueryDto } from './import-export.dto.js';
import { ExportService } from './export.service.js';
import { ImportService } from './import.service.js';

/**
 * Food import and export (spec §6.7, §7). Registered before FoodsController so that `export` and
 * `import` are never taken for a food id.
 */
@Controller('foods')
export class ImportExportController {
  constructor(
    private readonly imports: ImportService,
    private readonly exports: ExportService,
  ) {}

  /** Downloads the active foods as `ember-foods-YYYY-MM-DD.json` (date in the user's timezone). */
  @Get('export')
  async export(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<FoodExportFile> {
    const { filename, file } = await this.exports.exportFoods(user);
    sendAsDownload(res, filename);
    return file;
  }

  /** Validates and groups the file's items; saves nothing. The body is the file itself. */
  @Post('import/preview')
  @HttpCode(200)
  @RateLimit(...LIMIT_RULES.importPreview)
  preview(
    @CurrentUser() user: AuthUser,
    @ZodBody(importFileSchema) file: ImportFile,
  ): Promise<ImportPreviewResponse> {
    return this.imports.preview(user, file);
  }

  @Post('import')
  @HttpCode(200)
  @RateLimit(...LIMIT_RULES.importCommit)
  import(
    @CurrentUser() user: AuthUser,
    @Query() query: ImportQueryDto,
    @ZodBody(importFileSchema) file: ImportFile,
  ): Promise<ImportResult> {
    return this.imports.import(user, file, query.duplicateStrategy);
  }
}
