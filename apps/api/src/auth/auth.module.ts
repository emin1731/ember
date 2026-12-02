import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { PasswordService } from './password.service.js';
import { SessionCookie } from './session-cookie.js';
import { SessionService } from './session.service.js';
import { SessionsRepository } from './sessions.repository.js';
import { TokenService } from './token.service.js';
import { TokensRepository } from './tokens.repository.js';

@Module({
  imports: [UsersModule],
  providers: [
    PasswordService,
    TokenService,
    TokensRepository,
    SessionService,
    SessionsRepository,
    SessionCookie,
  ],
  exports: [PasswordService, TokenService, SessionService, SessionCookie],
})
export class AuthModule {}
