import { Body, Controller, Delete, HttpCode, Patch, Post, Res } from '@nestjs/common';
import type { MeResponse } from '@ember/shared';
import type { Response } from 'express';
import type { AuthUser, SessionContext } from '../auth/auth.types.js';
import { CurrentSession, CurrentUser } from '../auth/current-user.decorator.js';
import { SessionCookie } from '../auth/session-cookie.js';
import { TokenDto } from '../auth/auth.dto.js';
import { AllowUnverified, Public } from '../common/decorators.js';
import { LIMIT_RULES, RateLimit } from '../rate-limit/rate-limit.js';
import {
  ChangeEmailDto,
  ChangePasswordDto,
  DeleteAccountDto,
  UpdateProfileDto,
} from './account.dto.js';
import { AccountService } from './account.service.js';

@Controller('account')
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly cookie: SessionCookie,
  ) {}

  @Patch()
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body() body: UpdateProfileDto,
  ): Promise<MeResponse> {
    return this.account.updateProfile(user, body);
  }

  @Post('password')
  @HttpCode(204)
  @RateLimit(...LIMIT_RULES.passwordConfirm)
  async changePassword(
    @CurrentSession() session: SessionContext,
    @Body() body: ChangePasswordDto,
  ): Promise<void> {
    await this.account.changePassword(session, body.currentPassword, body.newPassword);
  }

  @Post('email')
  @HttpCode(202)
  @RateLimit(...LIMIT_RULES.changeEmail)
  async requestEmailChange(
    @CurrentUser() user: AuthUser,
    @Body() body: ChangeEmailDto,
  ): Promise<void> {
    await this.account.requestEmailChange(user, body.newEmail, body.password);
  }

  @Post('email/confirm')
  @Public()
  @HttpCode(204)
  @RateLimit(...LIMIT_RULES.tokenLinks)
  async confirmEmailChange(@Body() body: TokenDto): Promise<void> {
    await this.account.confirmEmailChange(body.token);
  }

  @Delete()
  @AllowUnverified()
  @HttpCode(204)
  @RateLimit(...LIMIT_RULES.passwordConfirm)
  async deleteAccount(
    @CurrentUser() user: AuthUser,
    @Body() body: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.account.deleteAccount(user, body.password);
    this.cookie.clear(res);
  }
}
