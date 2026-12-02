import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { problems } from '../common/problems.js';
import type { AuthUser, SessionContext } from './auth.types.js';

function sessionOf(context: ExecutionContext): SessionContext {
  const auth = context.switchToHttp().getRequest<Request>().auth;
  if (!auth) throw problems.unauthenticated();
  return auth;
}

/** The logged-in user. The only source of "who is asking" — never trust ids from the request. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => sessionOf(context).user,
);

/** The current session (user plus session id), for logout and "keep this session" operations. */
export const CurrentSession = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionContext => sessionOf(context),
);
