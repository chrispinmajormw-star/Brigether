import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async updateMe(userId: string, displayName: string) {
    const u = await this.prisma.user.update({ where: { id: userId }, data: { displayName: displayName.trim() } });
    return { id: u.id, email: u.email, displayName: u.displayName, timezone: u.timezone };
  }

  /** Deletes every meeting this user hosts (their invites go with them). */
  async clearMeetings(userId: string) {
    await this.prisma.meetingInvite.deleteMany({ where: { meeting: { hostId: userId } } });
    const r = await this.prisma.meeting.deleteMany({ where: { hostId: userId } });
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
