import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';
import { TokensRepository } from './tokens.repository.js';

@Module({
  imports: [UsersModule],
  providers: [PasswordService, TokenService, TokensRepository],
  exports: [PasswordService, TokenService],
})
export class AuthModule {}
