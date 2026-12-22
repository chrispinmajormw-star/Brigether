import { Controller, Get, Post, Put, Param, Body, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { MeetingsService } from './meetings.service';
import { LivekitService } from './livekit.service';
import { AgendaDto, AttendanceDto, CreateMeetingDto, RecapDto, RsvpDto, SuggestAgendaDto } from './dto';
import { RecapService } from './recap.service';

@Controller('meetings')
export class MeetingsController {
  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly livekitService: LivekitService,
    private readonly recap: RecapService,
  ) {}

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

  /* ---------- attendance, agenda and the after-meeting summary ---------- */

  /** The host's browser reports who is in the meeting; the server keeps the register. */
  @UseGuards(JwtGuard)
  @Put(':code/attendance')
  attendance(@Req() req: any, @Param('code') code: string, @Body() dto: AttendanceDto) {
    return this.recap.attendance(code, req.user.id, dto.present);
  }

  @UseGuards(JwtGuard)
  @Get(':code/summary')
  summary(@Req() req: any, @Param('code') code: string, @Query('day') day?: string) {
    return this.recap.summary(code, req.user.id, day);
  }

  @UseGuards(JwtGuard)
  @Put(':code/recap')
  saveRecap(@Req() req: any, @Param('code') code: string, @Body() dto: RecapDto) {
    return this.recap.saveRecap(code, req.user.id, dto);
  }

  @UseGuards(JwtGuard)
  @Put(':code/agenda')
  saveAgenda(@Req() req: any, @Param('code') code: string, @Body() dto: AgendaDto) {
    return this.recap.saveAgenda(code, req.user.id, dto.items);
  }

  /** The host or anyone invited (with an account) can add a point before the meeting. */
  @UseGuards(JwtGuard)
  @Post(':code/agenda')
  suggestAgenda(@Req() req: any, @Param('code') code: string, @Body() dto: SuggestAgendaDto) {
    return this.recap.suggestAgenda(code, req.user.id, dto.text);
  }
}
