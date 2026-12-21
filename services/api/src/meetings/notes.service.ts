import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class NotesService {
  constructor(private prisma: PrismaService) {}

  private async meetingId(code: string): Promise<string> {
    const m = await this.prisma.meeting.findUnique({ where: { code: code.toUpperCase() }, select: { id: true } });
    if (!m) throw new NotFoundException('Meeting not found');
    return m.id;
  }

  /** Your notes across all meetings, newest first. */
  async mine(userId: string) {
    const notes = await this.prisma.meetingNote.findMany({
      where: { userId, NOT: { content: '' } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: { meeting: { select: { code: true, title: true, scheduledStart: true, createdAt: true } } },
    });
    return notes.map((n: any) => ({
      code: n.meeting.code,
      title: n.meeting.title,
      meetingDate: n.meeting.scheduledStart ?? n.meeting.createdAt,
      content: n.content,
      updatedAt: n.updatedAt,
    }));
  }

  async get(code: string, userId: string) {
    const meetingId = await this.meetingId(code);
    const n = await this.prisma.meetingNote.findUnique({ where: { meetingId_userId: { meetingId, userId } } });
    return { content: n?.content ?? '', updatedAt: n?.updatedAt ?? null };
  }

  async save(code: string, userId: string, content: string) {
    const meetingId = await this.meetingId(code);
    const n = await this.prisma.meetingNote.upsert({
      where: { meetingId_userId: { meetingId, userId } },
      create: { meetingId, userId, content },
      update: { content },
    });
    return { content: n.content, updatedAt: n.updatedAt };
  }
}
