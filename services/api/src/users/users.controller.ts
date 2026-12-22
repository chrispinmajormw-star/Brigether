import { Body, Controller, Delete, Get, Patch, Put, Req, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { JwtGuard } from '../auth/jwt.guard';
import { AUTH_COOKIE, clearCookieOptions } from '../auth/cookie';
import { UsersService } from './users.service';
import { DeleteMeDto, RoomDto, UpdateMeDto } from './dto';

@Controller('users')
@UseGuards(JwtGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch('me')
  update(@Req() req: any, @Body() dto: UpdateMeDto) {
    return this.users.updateMe(req.user.id, dto.displayName);
  }

  @Get('me/room')
  room(@Req() req: any) {
    return this.users.getRoom(req.user.id);
  }

  @Put('me/room')
  setRoom(@Req() req: any, @Body() dto: RoomDto) {
    return this.users.setRoom(req.user.id, dto.code);
  }

  @Delete('me/meetings')
  clearMeetings(@Req() req: any) {
    return this.users.clearMeetings(req.user.id);
  }

  // Checks the password, so limit guesses: 5 per 15 minutes
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  @Delete('me')
  async remove(@Req() req: any, @Body() dto: DeleteMeDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.users.deleteMe(req.user.id, dto.password);
    res.clearCookie(AUTH_COOKIE, clearCookieOptions());
    return result;
  }
}
