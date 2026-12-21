import { Body, Controller, Get, Param, Put, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { NotesService } from './notes.service';
import { NoteDto } from './dto';

/** Private notes: each signed-in person has their own notes for each meeting. */
@Controller('notes')
@UseGuards(JwtGuard)
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  mine(@Req() req: any) {
    return this.notes.mine(req.user.id);
  }

  @Get(':code')
  get(@Req() req: any, @Param('code') code: string) {
    return this.notes.get(code, req.user.id);
  }

  @Put(':code')
  save(@Req() req: any, @Param('code') code: string, @Body() dto: NoteDto) {
    return this.notes.save(code, req.user.id, dto.content);
  }
}
