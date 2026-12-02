import { Injectable, type PipeTransform } from '@nestjs/common';
import { problems } from './problems.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates an `:id` path parameter. A malformed id is 404, exactly like an id that doesn't exist
 * or belongs to another user, so ids cannot be probed (spec §6).
 */
@Injectable()
export class IdParamPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!UUID.test(value)) throw problems.notFound();
    return value.toLowerCase();
  }
}
