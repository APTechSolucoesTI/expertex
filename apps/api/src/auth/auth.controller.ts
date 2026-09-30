import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { loginSchema } from '@expertex/shared';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';
import { ZodPipe } from '../common/zod.pipe';
import { CurrentUser } from './current-user.decorator';
import type { AuthUser } from './auth.types';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  private cookies(
    response: Response,
    tokens: { accessToken: string; refreshToken: string },
  ) {
    const secure = process.env.NODE_ENV === 'production';
    response.cookie('expertex_access', tokens.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      maxAge: 15 * 60 * 1000,
      path: '/',
    });
    response.cookie('expertex_refresh', tokens.refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      maxAge: 7 * 86400000,
      path: '/api/v1/auth',
    });
  }
  @Public()
  @Post('login')
  async login(
    @Body(new ZodPipe(loginSchema)) body: { email: string; password: string },
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(body.email, body.password);
    this.cookies(response, result);
    return { user: result.user };
  }
  @Public()
  @Post('refresh')
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.refresh(
      request.cookies?.expertex_refresh as string,
    );
    this.cookies(response, result);
    return { user: result.user };
  }
  @Public()
  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(
      request.cookies?.expertex_refresh as string | undefined,
    );
    response.clearCookie('expertex_access');
    response.clearCookie('expertex_refresh', { path: '/api/v1/auth' });
    return { ok: true };
  }
  @Get('me') me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
