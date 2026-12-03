import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { problems, toProblem } from './problems.js';

describe('toProblem', () => {
  it('returns ProblemException bodies unchanged', () => {
    const problem = toProblem(problems.validation([{ field: 'name', message: 'Required' }]));
    expect(problem).toEqual({
      type: '/problems/validation',
      title: 'Invalid request',
      status: 400,
      errors: [{ field: 'name', message: 'Required' }],
    });
  });

  it('maps Nest HTTP exceptions by status', () => {
    expect(toProblem(new NotFoundException()).type).toBe('/problems/not-found');
    expect(toProblem(new BadRequestException()).type).toBe('/problems/validation');
  });

  it('maps body-parser errors', () => {
    expect(toProblem({ type: 'entity.too.large', status: 413 }).type).toBe(
      '/problems/payload-too-large',
    );
    expect(toProblem({ type: 'entity.parse.failed', status: 400 }).errors).toEqual([
      { field: 'body', message: 'Malformed JSON' },
    ]);
  });

  it('maps body-parser errors wrapped by Nest’s Express adapter', () => {
    const parseError = Object.assign(new SyntaxError('Unexpected end of JSON input'), {
      type: 'entity.parse.failed',
      status: 400,
    });
    const wrapped = new BadRequestException(parseError.message, { cause: parseError });
    expect(toProblem(wrapped).errors).toEqual([{ field: 'body', message: 'Malformed JSON' }]);
  });

  it('turns anything else into a generic 500', () => {
    expect(toProblem(new Error('boom'))).toEqual({
      type: '/problems/internal',
      title: 'Something went wrong',
      status: 500,
    });
  });
});
