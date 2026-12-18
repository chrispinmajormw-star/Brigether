import { Body, Controller, Get, Post, Res, UseGuards, Req } from '@nestjs/common';
import { Response, CookieOptions } from 'express';
import { AuthService } from './auth.service';
import { SignupDto, LoginDto } from './dto';
import { JwtGuard } from '../auth/jwt.guard';

const COOKIE = 'brigether_token';
const isProd = process.env.NODE_ENV === 'production';

// In production the web app (brigether.cc.cd) and the API (Render) are on
// different sites, so the cookie must be SameSite=None + Secure to be sent.
// The token is also returned in the body so the web app can send it as a
// Bearer header — that works even in browsers that block third-party cookies.
const cookieOpts: CookieOptions = {
  httpOnly: true,
  sameSite: isProd ? 'none' : 'lax',
  secure: isProd,
  maxAge: 1000 * 60 * 60 * 24 * 7,
  path: '/',
};

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup')
  async signup(@Body() dto: SignupDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.signup(dto);
    res.cookie(COOKIE, token, cookieOpts);
    return { token, user };
  }

  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.login(dto);
    res.cookie(COOKIE, token, cookieOpts);
    return { token, user };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    const { maxAge, ...clearOpts } = cookieOpts;
    res.clearCookie(COOKIE, clearOpts);
    return { ok: true };
  }

  @UseGuards(JwtGuard)
  @Get('me')
  me(@Req() req: any) {
    return this.auth.me(req.user.id);
  }
}
