import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { rollForwardDue } from './recurrence';
import { MailService } from '../mail/mail.service';
import { EmailContext, cancelEmail, icsCancel, icsInvite, inviteEmail, joinUrlFor, reminderEmail } from './invite-email';

const MINUTE = 60 * 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends meeting invitations, and checks once a minute for meetings starting
 * within 15 minutes to send reminders. The check runs whenever the API is
 * awake (the keep-alive pinger keeps it awake during the day).
 */
@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(NotificationsService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private prisma: PrismaService, private mail: MailService) {}

  onModuleInit() {
    if (!this.mail.enabled) {
      this.log.warn('RESEND_API_KEY not set - invitation and reminder emails are off');
    }
    setTimeout(() => void this.tick(), 10_000);
    this.timer = setInterval(() => void this.tick(), MINUTE);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async contextFor(meetingId: string): Promise<{ ctx: EmailContext; invites: { id: string; email: string; inviteSentAt: Date | null }[] } | null> {
    const m = await this.prisma.meeting.findUnique({
      where: { id: meetingId },
      include: { invites: true, host: true },
    });
    if (!m) return null;
    const ctx: EmailContext = {
      meeting: m,
      hostName: m.host?.displayName ?? 'Your host',
      hostEmail: m.host?.email ?? 'no-reply@brigether.cc.cd',
      joinUrl: joinUrlFor(m.code),
    };
    return { ctx, invites: m.invites };
  }

  /** Emails every invitee of a meeting who hasn't been emailed yet. */
  async sendInvites(meetingId: string): Promise<void> {
    const data = await this.contextFor(meetingId);
    if (!data) return;
    const { ctx, invites } = data;
    for (const inv of invites.filter((i) => !i.inviteSentAt)) {
      const mail = inviteEmail(ctx);
      const ics = icsInvite(ctx, inv.email);
      const ok = await this.mail.send({
        to: inv.email,
        ...mail,
        attachments: ics ? [{ filename: 'invite.ics', content: ics, contentType: 'text/calendar; method=REQUEST' }] : undefined,
      });
      if (ok) {
        await this.prisma.meetingInvite.update({ where: { id: inv.id }, data: { inviteSentAt: new Date() } });
      }
      await sleep(600); // Resend free tier allows ~2 requests/second
    }
  }

  /** Tells everyone who was invited that the meeting is cancelled (and removes it from their calendar). */
  async sendCancellation(meetingId: string): Promise<void> {
    const data = await this.contextFor(meetingId);
    if (!data) return;
    const { ctx, invites } = data;
    const mail = cancelEmail(ctx);
    for (const inv of invites) {
      const ics = icsCancel(ctx, inv.email);
      await this.mail.send({
        to: inv.email,
        ...mail,
        attachments: ics ? [{ filename: 'cancel.ics', content: ics, contentType: 'text/calendar; method=CANCEL' }] : undefined,
      });
      await sleep(600);
    }
    if (invites.length) this.log.log(`Sent ${invites.length} cancellation(s) for meeting ${ctx.meeting.code}`);
  }

  private async tick(): Promise<void> {
    if (this.running || !this.mail.enabled) return;
    this.running = true;
    try {
      await rollForwardDue(this.prisma).catch(() => {});
      const now = Date.now();
      const due = await this.prisma.meeting.findMany({
        where: {
          status: 'scheduled',
          reminderSentAt: null,
          scheduledStart: { gte: new Date(now - 5 * MINUTE), lte: new Date(now + 15 * MINUTE) },
        },
        select: { id: true, createdAt: true, scheduledStart: true },
        take: 20,
      });
      for (const m of due) {
        // Claim it first so a reminder is never sent twice.
        const claimed = await this.prisma.meeting.updateMany({
          where: { id: m.id, reminderSentAt: null },
          data: { reminderSentAt: new Date() },
        });
        if (claimed.count !== 1) continue;
        // Meetings booked less than ~16 min ahead already got the invite just now.
        if (m.scheduledStart && m.scheduledStart.getTime() - m.createdAt.getTime() < 16 * MINUTE) continue;
        await this.sendReminders(m.id);
      }
    } catch (err) {
      this.log.error(`Reminder check failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async sendReminders(meetingId: string): Promise<void> {
    const data = await this.contextFor(meetingId);
    if (!data) return;
    const { ctx, invites } = data;
    const recipients = Array.from(new Set([ctx.hostEmail, ...invites.map((i) => i.email)]))
      .filter((e) => e && !e.startsWith('no-reply@'));
    const mail = reminderEmail(ctx);
    for (const to of recipients) {
      await this.mail.send({ to, ...mail });
      await sleep(600);
    }
    this.log.log(`Sent ${recipients.length} reminder(s) for meeting ${ctx.meeting.code}`);
  }
}
