import { HttpException } from '@nestjs/common';
import { PROBLEM_TYPES, type FieldError, type ProblemDetails } from '@ember/shared';

/** An HTTP error that is rendered as RFC 9457 problem details exactly as given. */
export class ProblemException extends HttpException {
  constructor(readonly problem: ProblemDetails) {
    super(problem, problem.status);
  }
}

export const problems = {
  validation: (errors: FieldError[], detail?: string) =>
    new ProblemException({
      type: PROBLEM_TYPES.validation,
      title: 'Invalid request',
      status: 400,
      ...(detail ? { detail } : {}),
      errors,
    }),
  notFound: () =>
    new ProblemException({ type: PROBLEM_TYPES.notFound, title: 'Not found', status: 404 }),
  csrf: () =>
    new ProblemException({
      type: PROBLEM_TYPES.csrf,
      title: 'Cross-site request rejected',
      status: 403,
    }),
};

const TYPE_BY_STATUS: Record<number, string> = {
  400: PROBLEM_TYPES.validation,
  401: PROBLEM_TYPES.unauthenticated,
  404: PROBLEM_TYPES.notFound,
  413: PROBLEM_TYPES.payloadTooLarge,
  429: PROBLEM_TYPES.rateLimited,
  500: PROBLEM_TYPES.internal,
};

const TITLE_BY_STATUS: Record<number, string> = {
  400: 'Invalid request',
  401: 'Not logged in',
  403: 'Forbidden',
  404: 'Not found',
  405: 'Method not allowed',
  413: 'Request body too large',
  429: 'Too many requests',
  500: 'Something went wrong',
  503: 'Service unavailable',
};

/**
 * Errors thrown by Express's body parser (they reach Nest's exception filter) carry an HTTP
 * status and a `type` such as `entity.too.large`.
 */
interface BodyParserError {
  status: number;
  type: string;
}

function isBodyParserError(error: unknown): error is BodyParserError {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as BodyParserError).type === 'string' &&
    (error as BodyParserError).type.startsWith('entity.') &&
    typeof (error as BodyParserError).status === 'number'
  );
}

function fromStatus(status: number, detail?: string): ProblemDetails {
  return {
    type: TYPE_BY_STATUS[status] ?? 'about:blank',
    title: TITLE_BY_STATUS[status] ?? 'Error',
    status,
    ...(detail ? { detail } : {}),
  };
}

/** Maps any thrown value to problem details. Unknown errors become a generic 500. */
export function toProblem(error: unknown): ProblemDetails {
  if (error instanceof ProblemException) return error.problem;
  if (isBodyParserError(error)) {
    if (error.type === 'entity.parse.failed') {
      return { ...fromStatus(400), errors: [{ field: 'body', message: 'Malformed JSON' }] };
    }
    return fromStatus(error.status);
  }
  if (error instanceof HttpException) {
    return fromStatus(error.getStatus());
  }
  return fromStatus(500);
}
