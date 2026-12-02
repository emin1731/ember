/** Postgres error codes the app reacts to. */
const UNIQUE_VIOLATION = '23505';

interface PgError {
  code?: string;
  constraint?: string;
}

/** Drizzle wraps driver errors (`DrizzleQueryError`), so the pg error may be in `cause`. */
function pgErrorOf(error: unknown): PgError | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const direct = error as PgError & { cause?: unknown };
  if (typeof direct.code === 'string') return direct;
  return direct.cause ? pgErrorOf(direct.cause) : undefined;
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const pg = pgErrorOf(error);
  return (
    pg?.code === UNIQUE_VIOLATION && (constraint === undefined || pg.constraint === constraint)
  );
}
