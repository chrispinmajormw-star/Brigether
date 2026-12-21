import { Controller, Get, Post, Param, Body, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { MeetingsService } from './meetings.service';
import { LivekitService } from './livekit.service';
import { CreateMeetingDto, RsvpDto } from './dto';

@Controller('meetings')
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService, private readonly livekitService: LivekitService) {}

  @UseGuards(JwtGuard)
  @Post()
  create(@Req() req: any, @Body() dto: CreateMeetingDto) {
    return this.meetingsService.create(req.user.id, dto);
  }

  @UseGuards(JwtGuard)
  @Get('mine')
  mine(@Req() req: any) {
    return this.meetingsService.listForHost(req.user.id);
  }

  // Must stay above ':code' so "invited" is not read as a meeting code.
  @UseGuards(JwtGuard)
  @Get('invited')
  invited(@Req() req: any) {
    return this.meetingsService.invitedFor(req.user.id);
  }

  @Get(':code')
  byCode(@Param('code') code: string) {
    return this.meetingsService.byCode(code);
  }

  /** Gives the host key to the meeting's owner only, so they join the live room as host. */
  @UseGuards(JwtGuard)
  @Get(':code/host-key')
  async hostKey(@Req() req: any, @Param('code') code: string) {
    const meeting = await this.meetingsService.assertHost(code, req.user.id);
    return { hostKey: this.livekitService.hostKey(meeting.code) };
  }

  @UseGuards(JwtGuard)
  @Post(':code/end')
  end(@Req() req: any, @Param('code') code: string) {
    return this.meetingsService.end(code, req.user.id);
  }

  @UseGuards(JwtGuard)
  @Post(':code/reopen')
  reopen(@Req() req: any, @Param('code') code: string) {
    return this.meetingsService.reopen(code, req.user.id);
  }

  @UseGuards(JwtGuard)
  @Post(':code/rsvp')
  rsvp(@Req() req: any, @Param('code') code: string, @Body() dto: RsvpDto) {
    return this.meetingsService.rsvp(code, req.user.id, dto.response);
  }

  @UseGuards(JwtGuard)
  @Post(':code/cancel')
  cancel(@Req() req: any, @Param('code') code: string) {
    return this.meetingsService.cancel(code, req.user.id);
  }
}
