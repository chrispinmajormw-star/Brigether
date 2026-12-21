import { Body, Controller, Get, Post, Res, UseGuards, Req } from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { SignupDto, LoginDto } from './dto';
import { JwtGuard } from '../auth/jwt.guard';
import { AUTH_COOKIE, authCookieOptions, clearCookieOptions } from './cookie';

// The token is also returned in the body so the web app can send it as a
// Bearer header - that works even in browsers that block third-party cookies.
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup')
  async signup(@Body() dto: SignupDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.signup(dto);
    res.cookie(AUTH_COOKIE, token, authCookieOptions);
    return { token, user };
  }

  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.login(dto);
    res.cookie(AUTH_COOKIE, token, authCookieOptions);
    return { token, user };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(AUTH_COOKIE, clearCookieOptions());
    return { ok: true };
  }

  @UseGuards(JwtGuard)
  @Get('me')
  me(@Req() req: any) {
    return this.auth.me(req.user.id);
  }
}
