import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../../src/db/migrate.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** One Postgres 18 container per test run, with all migrations applied. */
export default async function setup(project: TestProject) {
  const container = await new PostgreSqlContainer('postgres:18')
    .withDatabase('ember_test')
    .withUsername('ember')
    .withPassword('ember')
    .start();
  const url = container.getConnectionUri();
  await runMigrations(url);
  project.provide('databaseUrl', url);
  return async () => {
    await container.stop();
  };
}
