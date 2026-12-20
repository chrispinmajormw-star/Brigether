"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var NotificationsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../common/prisma.service");
const mail_service_1 = require("../mail/mail.service");
const invite_email_1 = require("./invite-email");
const MINUTE = 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * Sends meeting invitations, and checks once a minute for meetings starting
 * within 15 minutes to send reminders. The check runs whenever the API is
 * awake (the keep-alive pinger keeps it awake during the day).
 */
let NotificationsService = NotificationsService_1 = class NotificationsService {
    constructor(prisma, mail) {
        this.prisma = prisma;
        this.mail = mail;
        this.log = new common_1.Logger(NotificationsService_1.name);
        this.running = false;
    }
    onModuleInit() {
        if (!this.mail.enabled) {
            this.log.warn('RESEND_API_KEY not set - invitation and reminder emails are off');
        }
        setTimeout(() => void this.tick(), 10_000);
        this.timer = setInterval(() => void this.tick(), MINUTE);
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
    }
    async contextFor(meetingId) {
        const m = await this.prisma.meeting.findUnique({
            where: { id: meetingId },
            include: { invites: true, host: true },
        });
        if (!m)
            return null;
        const ctx = {
            meeting: m,
            hostName: m.host?.displayName ?? 'Your host',
            hostEmail: m.host?.email ?? 'no-reply@brigether.cc.cd',
            joinUrl: (0, invite_email_1.joinUrlFor)(m.code),
        };
        return { ctx, invites: m.invites };
    }
    /** Emails every invitee of a meeting who hasn't been emailed yet. */
    async sendInvites(meetingId) {
        const data = await this.contextFor(meetingId);
        if (!data)
            return;
        const { ctx, invites } = data;
        for (const inv of invites.filter((i) => !i.inviteSentAt)) {
            const mail = (0, invite_email_1.inviteEmail)(ctx);
            const ics = (0, invite_email_1.icsInvite)(ctx, inv.email);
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
    async tick() {
        if (this.running || !this.mail.enabled)
            return;
        this.running = true;
        try {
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
                if (claimed.count !== 1)
                    continue;
                // Meetings booked less than ~16 min ahead already got the invite just now.
                if (m.scheduledStart && m.scheduledStart.getTime() - m.createdAt.getTime() < 16 * MINUTE)
                    continue;
                await this.sendReminders(m.id);
            }
        }
        catch (err) {
            this.log.error(`Reminder check failed: ${err.message}`);
        }
        finally {
            this.running = false;
        }
    }
    async sendReminders(meetingId) {
        const data = await this.contextFor(meetingId);
        if (!data)
            return;
        const { ctx, invites } = data;
        const recipients = Array.from(new Set([ctx.hostEmail, ...invites.map((i) => i.email)]))
            .filter((e) => e && !e.startsWith('no-reply@'));
        const mail = (0, invite_email_1.reminderEmail)(ctx);
        for (const to of recipients) {
            await this.mail.send({ to, ...mail });
            await sleep(600);
        }
        this.log.log(`Sent ${recipients.length} reminder(s) for meeting ${ctx.meeting.code}`);
    }
};
exports.NotificationsService = NotificationsService;
exports.NotificationsService = NotificationsService = NotificationsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, mail_service_1.MailService])
], NotificationsService);
