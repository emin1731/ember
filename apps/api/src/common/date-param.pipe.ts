import { Injectable, type PipeTransform } from '@nestjs/common';
import { isIsoDate } from '@ember/shared';
import { problems } from './problems.js';

/** Validates a `YYYY-MM-DD` path parameter (400 on the `date` field otherwise). */
@Injectable()
export class DateParamPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isIsoDate(value)) throw problems.field('date', 'Enter a valid date (YYYY-MM-DD)');
    return value;
  }
}
