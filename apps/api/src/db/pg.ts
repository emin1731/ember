import pg from 'pg';

// Keep DATE values as `YYYY-MM-DD` strings: converting them to JavaScript Dates shifts them by the
// server's timezone. NUMERIC values are already returned as strings (parsed with decimal.js).
pg.types.setTypeParser(pg.types.builtins.DATE, (value: string) => value);

export function createPool(connectionString: string, max = 10): pg.Pool {
  return new pg.Pool({ connectionString, max });
}
