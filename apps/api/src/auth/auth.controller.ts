import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AllowUnverified, Public } from '../common/decorators.js';
import { LIMIT_RULES, RateLimit } from '../rate-limit/rate-limit.js';
import { RegisterDto, TokenDto } from './auth.dto.js';
import { AuthService } from './auth.service.js';
import type { AuthUser } from './auth.types.js';
import { CurrentUser } from './current-user.decorator.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Public()
  @HttpCode(202)
  @RateLimit(...LIMIT_RULES.register)
  async register(@Body() body: RegisterDto): Promise<void> {
    await this.auth.register(body);
  }

  @Post('verify-email')
  @Public()
  @HttpCode(204)
  @RateLimit(...LIMIT_RULES.tokenLinks)
  async verifyEmail(@Body() body: TokenDto): Promise<void> {
    await this.auth.verifyEmail(body.token);
  }

  @Post('resend-verification')
  @AllowUnverified()
  @HttpCode(204)
  @RateLimit(...LIMIT_RULES.resendVerification)
  async resendVerification(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.resendVerification(user);
  }
}
