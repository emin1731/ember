import 'reflect-metadata';
import { Module, type Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { configureApp } from '../../src/app.factory.js';
import { AppModule } from '../../src/app.module.js';

/** Boots the real AppModule (plus optional test-only controllers) with the production HTTP setup. */
export async function createTestApp(
  controllers: Type[] = [],
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<NestExpressApplication> {
  @Module({ imports: [AppModule], controllers })
  class TestAppModule {}

  const moduleRef = await customize(
    Test.createTestingModule({ imports: [TestAppModule] }),
  ).compile();
  const app = configureApp(moduleRef.createNestApplication<NestExpressApplication>());
  await app.init();
  return app;
}
