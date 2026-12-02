import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE, type Database, type Tx } from './db.tokens.js';

/** Lets services run several repository calls in one transaction without touching Drizzle. */
@Injectable()
export class UnitOfWork {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  run<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }
}
