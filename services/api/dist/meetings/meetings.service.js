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
var MeetingsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MeetingsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../common/prisma.service");
const notifications_service_1 = require("./notifications.service");
function generateCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 8; i++)
        out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
}
function normalizeEmails(list) {
    if (!list)
        return [];
    return Array.from(new Set(list.map((e) => e.trim().toLowerCase()).filter(Boolean)));
}
let MeetingsService = MeetingsService_1 = class MeetingsService {
    constructor(prisma, notifications) {
        this.prisma = prisma;
        this.notifications = notifications;
        this.log = new common_1.Logger(MeetingsService_1.name);
    }
    async create(hostId, dto) {
        let code = generateCode();
        while (await this.prisma.meeting.findUnique({ where: { code } }))
            code = generateCode();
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
    async byCode(code) {
        const m = await this.prisma.meeting.findUnique({ where: { code: code.toUpperCase() } });
        if (!m)
            throw new common_1.NotFoundException('Meeting not found');
        return m;
    }
    async listForHost(hostId) {
        return this.prisma.meeting.findMany({
            where: { hostId },
            orderBy: { createdAt: 'desc' },
            take: 50,
            include: { invites: { select: { email: true } } },
        });
    }
    async end(meetingId, hostId) {
        const m = await this.prisma.meeting.findUnique({ where: { id: meetingId } });
        if (!m)
            throw new common_1.NotFoundException();
        if (m.hostId !== hostId)
            throw new common_1.ForbiddenException();
        return this.prisma.meeting.update({ where: { id: meetingId }, data: { status: 'ended' } });
    }
};
exports.MeetingsService = MeetingsService;
exports.MeetingsService = MeetingsService = MeetingsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, notifications_service_1.NotificationsService])
], MeetingsService);
