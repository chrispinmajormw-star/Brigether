import { BadRequestException, Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { CreateMeetingDto } from './dto';
import { NotificationsService } from './notifications.service';

function generateCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

function normalizeEmails(list?: string[]): string[] {
  if (!list) return [];
  return Array.from(new Set(list.map((e) => e.trim().toLowerCase()).filter(Boolean)));
}

@Injectable()
export class MeetingsService {
  private readonly log = new Logger(MeetingsService.name);

  constructor(private prisma: PrismaService, private notifications: NotificationsService) {}

  async create(hostId: string, dto: CreateMeetingDto) {
    let code = generateCode();
    while (await this.prisma.meeting.findUnique({ where: { code } })) code = generateCode();
    const invitees = normalizeEmails(dto.invitees);
    const meeting = await this.prisma.meeting.create({
      data: {
        hostId,
        code,
        title: dto.title,
        scheduledStart: dto.scheduledStart ? new Date(dto.scheduledStart) : null,
        scheduledEnd: dto.scheduledEnd ? new Date(dto.scheduledEnd) : null,
        timezone: dto.timezone ?? 'Africa/Blantyre',
        recordingEnabled: dto.recordingEnabled ?? false,
        lowBandwidthDefault: dto.lowBandwidthDefault ?? false,
        status: dto.scheduledStart ? 'scheduled' : 'live',
        invites: invitees.length ? { create: invitees.map((email) => ({ email })) } : undefined,
      },
      include: { invites: { select: { email: true } } },
    });
    if (invitees.length) {
      // Send in the background so the host isn't kept waiting.
      void this.notifications
        .sendInvites(meeting.id)
        .catch((err) => this.log.error(`Invite emails failed for ${meeting.code}: ${err.message}`));
    }
    return meeting;
  }

  async byCode(code: string) {
    const m = await this.prisma.meeting.findUnique({ where: { code: code.toUpperCase() } });
    if (!m) throw new NotFoundException('Meeting not found');
    return m;
  }

  /** Returns the meeting if this user is its host, otherwise 403. */
  async assertHost(code: string, userId: string) {
    const m = await this.byCode(code);
    if (!m.hostId || m.hostId !== userId) throw new ForbiddenException('Only the host can do this');
    return m;
  }

  async listForHost(hostId: string) {
    return this.prisma.meeting.findMany({
      where: { hostId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { invites: { select: { email: true } } },
    });
  }

  /** Host ends the meeting for everyone. */
  async end(code: string, hostId: string) {
    const m = await this.assertHost(code, hostId);
    return this.prisma.meeting.update({ where: { id: m.id }, data: { status: 'ended' } });
  }

  /** Host starts an ended meeting again with the same code. */
  async reopen(code: string, hostId: string) {
    const m = await this.assertHost(code, hostId);
    if (m.status === 'cancelled') throw new BadRequestException('This meeting was cancelled');
    return this.prisma.meeting.update({ where: { id: m.id }, data: { status: 'live' } });
  }

  /** Host cancels a meeting. Invitees get a cancellation email. */
  async cancel(code: string, hostId: string) {
    const m = await this.assertHost(code, hostId);
    if (m.status === 'cancelled') return m;
    const updated = await this.prisma.meeting.update({ where: { id: m.id }, data: { status: 'cancelled' } });
    void this.notifications
      .sendCancellation(m.id)
      .catch((err) => this.log.error(`Cancellation emails failed for ${m.code}: ${err.message}`));
    return updated;
  }
}
