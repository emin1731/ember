import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { MeResponse, RegisterResponse } from '@ember/shared';
import type { Request, Response } from 'express';
import { AllowUnverified, Public } from '../common/decorators.js';
import { LIMIT_RULES, RateLimit } from '../rate-limit/rate-limit.js';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  TokenDto,
} from './auth.dto.js';
import { AuthService, toMe } from './auth.service.js';
import type { AuthUser, SessionContext } from './auth.types.js';
import { CurrentSession, CurrentUser } from './current-user.decorator.js';
import { SessionCookie } from './session-cookie.js';
import { SessionService } from './session.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly cookie: SessionCookie,
  ) {}

  @Post('register')
  @Public()
  @HttpCode(202)
  @RateLimit(...LIMIT_RULES.register)
  register(@Body() body: RegisterDto): Promise<RegisterResponse> {
    return this.auth.register(body);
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

  @Post('login')
  @Public()
  @HttpCode(200)
  @RateLimit(...LIMIT_RULES.login)
  async login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeResponse> {
    const { me, token, expiresAt } = await this.auth.login(body, this.cookie.read(req));
    this.cookie.set(res, token, expiresAt);
    return me;
  }

  @Post('logout')
  @AllowUnverified()
  @HttpCode(204)
  async logout(
    @CurrentSession() session: SessionContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.sessions.revoke(session.sessionId);
    this.cookie.clear(res);
  }

  @Post('logout-all')
  @AllowUnverified()
  @HttpCode(204)
  async logoutAll(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.sessions.revokeAll(user.id);
    this.cookie.clear(res);
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(204)
  @RateLimit(...LIMIT_RULES.forgotPassword)
  forgotPassword(@Body() body: ForgotPasswordDto): void {
    this.auth.forgotPassword(body.email);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(204)
  @RateLimit(...LIMIT_RULES.tokenLinks)
  async resetPassword(
    @Body() body: ResetPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.resetPassword(body.token, body.newPassword);
    // All sessions ended, including any this browser had.
    this.cookie.clear(res);
  }

  @Get('me')
  @AllowUnverified()
  me(@CurrentUser() user: AuthUser): MeResponse {
    return toMe(user);
  }
}
