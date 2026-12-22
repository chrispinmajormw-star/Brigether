import { BadRequestException, Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { CreateMeetingDto } from './dto';
import { NotificationsService } from './notifications.service';
import { rollForwardDue } from './recurrence';

function generateCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

/** Fields anyone with the code may see (no recap, no internal fields). */
const PUBLIC_FIELDS = {
  id: true, code: true, title: true, hostId: true, status: true, scheduledStart: true, scheduledEnd: true,
  timezone: true, lowBandwidthDefault: true, recordingEnabled: true, agenda: true, createdAt: true,
  recurrence: true, personal: true,
} as const;

export type AgendaItem = { id: string; text: string; done: boolean; by?: string };
export const agendaId = () => Math.random().toString(36).slice(2, 10);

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
        recurrence: dto.scheduledStart && dto.recurrence ? dto.recurrence : null,
        agenda: dto.agenda?.length
          ? dto.agenda.map((t) => t.trim()).filter(Boolean).map((text) => ({ id: agendaId(), text, done: false }))
          : undefined,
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

  /** Moves finished repeating meetings on to their next date (see recurrence.ts). */
  rollForwardDue() {
    return rollForwardDue(this.prisma);
  }

  async byCode(code: string) {
    const m = await this.prisma.meeting.findUnique({ where: { code: code.toUpperCase() }, select: PUBLIC_FIELDS });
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
    await this.rollForwardDue().catch(() => {});
    return this.prisma.meeting.findMany({
      where: { hostId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { invites: { select: { email: true, response: true } } },
    });
  }

  /** Meetings other people invited this user to (matched by their account email). */
  async invitedFor(userId: string) {
    const me = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!me) return [];
    const email = me.email.toLowerCase();
    await this.rollForwardDue().catch(() => {});
    const invites = await this.prisma.meetingInvite.findMany({
      where: {
        email,
        meeting: { status: { in: ['scheduled', 'live'] }, NOT: { hostId: userId } },
      },
      include: {
        meeting: {
          include: {
            host: { select: { displayName: true } },
            invites: { select: { response: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return invites.map(({ meeting: m, response }: any) => ({
      id: m.id,
      code: m.code,
      title: m.title,
      status: m.status,
      scheduledStart: m.scheduledStart,
      scheduledEnd: m.scheduledEnd,
      timezone: m.timezone,
      hostName: m.host?.displayName ?? 'Someone',
      agenda: m.agenda ?? [],
      recurrence: m.recurrence ?? null,
      myResponse: response,
      counts: {
        invited: m.invites.length,
        going: m.invites.filter((i: { response: string | null }) => i.response === 'going').length,
        declined: m.invites.filter((i: { response: string | null }) => i.response === 'declined').length,
      },
    }));
  }

  /** An invited person answers Going / Can't go. */
  async rsvp(code: string, userId: string, response: 'going' | 'declined') {
    const me = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    const m = await this.byCode(code);
    const invite = me
      ? await this.prisma.meetingInvite.findUnique({
          where: { meetingId_email: { meetingId: m.id, email: me.email.toLowerCase() } },
        })
      : null;
    if (!invite) throw new ForbiddenException('You were not invited to this meeting');
    await this.prisma.meetingInvite.update({
      where: { id: invite.id },
      data: { response, respondedAt: new Date() },
    });
    return { ok: true, response };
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
