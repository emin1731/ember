import { inject } from 'vitest';

// Runs before each test file is imported, so ConfigModule validates the container's URL.
process.env.DATABASE_URL = inject('databaseUrl');
