import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async updateMe(userId: string, displayName: string) {
    const u = await this.prisma.user.update({ where: { id: userId }, data: { displayName: displayName.trim() } });
    return { id: u.id, email: u.email, displayName: u.displayName, timezone: u.timezone };
  }

  /** Your personal room: one permanent code and link that always opens your meeting. */
  async getRoom(userId: string) {
    const m = await this.prisma.meeting.findFirst({ where: { hostId: userId, personal: true }, select: { code: true } });
    return { code: m?.code ?? null };
  }

  async setRoom(userId: string, rawCode: string) {
    const code = rawCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(code)) throw new BadRequestException('Use 4 to 12 letters or numbers, no spaces');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
    if (!user) throw new UnauthorizedException();
    const taken = await this.prisma.meeting.findUnique({ where: { code }, select: { hostId: true, personal: true } });
    const mine = await this.prisma.meeting.findFirst({ where: { hostId: userId, personal: true }, select: { id: true, code: true } });
    if (taken && !(mine && mine.code === code)) throw new ConflictException('That code is already in use. Try another one.');
    if (mine) {
      await this.prisma.meeting.update({ where: { id: mine.id }, data: { code, status: 'live' } });
    } else {
      await this.prisma.meeting.create({
        data: { hostId: userId, code, title: `${user.displayName}'s room`, status: 'live', personal: true },
      });
    }
    return { code };
  }

  /** Deletes every meeting this user hosts (their invites go with them). */
  async clearMeetings(userId: string) {
    // Keeps the personal room (delete the account to remove that too).
    await this.prisma.meetingInvite.deleteMany({ where: { meeting: { hostId: userId, personal: false } } });
    const r = await this.prisma.meeting.deleteMany({ where: { hostId: userId, personal: false } });
    return { count: r.count };
  }

  /** Permanently deletes the account and the data tied to it. Needs the password. */
  async deleteMe(userId: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const ok = !!user.passwordHash && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) throw new UnauthorizedException('That password is not correct');

    const owned = await this.prisma.workspace.findMany({ where: { ownerId: userId }, select: { id: true } });
    const wsIds = owned.map((w: { id: string }) => w.id);

    await this.prisma.$transaction([
      // workspaces this user owns
      this.prisma.meeting.updateMany({ where: { workspaceId: { in: wsIds } }, data: { workspaceId: null } }),
      this.prisma.workspaceMember.deleteMany({ where: { workspaceId: { in: wsIds } } }),
      this.prisma.workspace.deleteMany({ where: { id: { in: wsIds } } }),
      // memberships in other workspaces
      this.prisma.workspaceMember.deleteMany({ where: { userId } }),
      // meetings they host, and invites sent to them by others
      this.prisma.meetingInvite.deleteMany({ where: { meeting: { hostId: userId } } }),
      this.prisma.meeting.deleteMany({ where: { hostId: userId } }),
      this.prisma.meetingInvite.deleteMany({ where: { email: user.email.toLowerCase() } }),
      // the account itself
      this.prisma.user.delete({ where: { id: userId } }),
    ]);
    return { ok: true };
  }
}
