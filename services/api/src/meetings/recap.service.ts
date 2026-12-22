import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AgendaItem, MeetingsService, agendaId } from './meetings.service';
import { PresentDto, RecapDto } from './dto';

type RecapPoll = { id: string; question: string; options: string[]; counts: number[]; at: string };
type RecapQuestion = { text: string; author: string | null; votes: number; answered: boolean };
type Recap = { polls: RecapPoll[]; questions?: RecapQuestion[]; questionsByDay?: Record<string, RecapQuestion[]> };

/** Occurrences are told apart by their (UTC) day. */
const dayKey = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

const str = (v: unknown, max: number) => String(v ?? '').slice(0, max);

@Injectable()
export class RecapService {
  constructor(private prisma: PrismaService, private meetings: MeetingsService) {}

  /** Snapshot of who is in the meeting right now (sent by the host's browser every so often). */
  async attendance(code: string, hostId: string, present: PresentDto[]) {
    const m = await this.meetings.assertHost(code, hostId);
    const now = new Date();
    const open: { id: string; identity: string }[] = await this.prisma.attendance.findMany({
      where: { meetingId: m.id, leftAt: null },
      select: { id: true, identity: true },
    });
    const openIds = new Set(open.map((a) => a.identity));
    const presentIds = Array.from(new Set(present.map((p) => p.identity)));
    const toClose = open.filter((a) => !presentIds.includes(a.identity)).map((a) => a.id);
    const toCreate = present.filter((p, i) => !openIds.has(p.identity) && present.findIndex((x) => x.identity === p.identity) === i);

    await this.prisma.$transaction([
      this.prisma.attendance.updateMany({ where: { id: { in: toClose } }, data: { leftAt: now } }),
      this.prisma.attendance.updateMany({
        where: { meetingId: m.id, leftAt: null, identity: { in: presentIds } },
        data: { lastSeenAt: now },
      }),
      this.prisma.attendance.createMany({
        data: toCreate.map((p) => ({
          meetingId: m.id, identity: p.identity, name: p.name.trim() || 'Guest', isHost: !!p.host, joinedAt: now, lastSeenAt: now,
        })),
      }),
    ]);
    return { ok: true, present: presentIds.length };
  }

  /** Everything for the after-meeting summary page (host only). For repeating meetings, pick an occurrence by day. */
  async summary(code: string, hostId: string, day?: string) {
    const base = await this.meetings.assertHost(code, hostId);
    const m = await this.prisma.meeting.findUnique({
      where: { id: base.id },
      include: {
        attendance: { orderBy: { joinedAt: 'asc' } },
        invites: { select: { email: true, response: true } },
      },
    });
    if (!m) throw new BadRequestException();
    const recap: Recap = (m.recap as any) ?? { polls: [] };
    const byDay = recap.questionsByDay ?? {};
    const days = Array.from(new Set([
      ...m.attendance.map((a: any) => dayKey(a.joinedAt)),
      ...(recap.polls ?? []).map((p) => dayKey(p.at)),
      ...Object.keys(byDay),
    ])).sort().reverse();
    const selected = day && days.includes(day) ? day : days[0] ?? null;
    const latest = days[0] ?? null;
    const inDay = (d: Date | string) => !selected || dayKey(d) === selected;
    const questions = selected && byDay[selected]
      ? byDay[selected]
      : selected === latest ? recap.questions ?? [] : [];

    return {
      code: m.code,
      title: m.title,
      status: m.status,
      createdAt: m.createdAt,
      scheduledStart: m.scheduledStart,
      scheduledEnd: m.scheduledEnd,
      timezone: m.timezone,
      recurrence: m.recurrence,
      personal: m.personal,
      days,
      day: selected,
      agenda: (m.agenda as any) ?? [],
      invites: m.invites,
      attendance: m.attendance.filter((a: any) => inDay(a.joinedAt)).map((a: any) => ({
        name: a.name, isHost: a.isHost, joinedAt: a.joinedAt, leftAt: a.leftAt ?? a.lastSeenAt, stillIn: !a.leftAt,
      })),
      polls: (recap.polls ?? []).filter((p) => inDay(p.at)),
      questions,
    };
  }

  async saveRecap(code: string, hostId: string, dto: RecapDto) {
    const base = await this.meetings.assertHost(code, hostId);
    const row = await this.prisma.meeting.findUnique({ where: { id: base.id }, select: { recap: true } });
    const current: Recap = (row?.recap as any) ?? { polls: [], questions: [] };
    const polls = [...(current.polls ?? [])];
    for (const p of dto.polls ?? []) {
      const options = (Array.isArray(p?.options) ? p.options : []).slice(0, 5).map((o: unknown) => str(o, 60));
      const counts = options.map((_: string, i: number) => Math.max(0, Number(p?.counts?.[i]) || 0));
      const clean: RecapPoll = { id: str(p?.id, 40), question: str(p?.question, 200), options, counts, at: new Date().toISOString() };
      if (!clean.id || !clean.question || options.length < 2) continue;
      const i = polls.findIndex((x) => x.id === clean.id);
      if (i >= 0) polls[i] = clean; else polls.push(clean);
    }
    const questionsByDay = { ...(current.questionsByDay ?? {}) };
    if (dto.questions) {
      questionsByDay[dayKey(new Date())] = dto.questions.slice(0, 100).map((q: any) => ({
        text: str(q?.text, 300), author: q?.author ? str(q.author, 60) : null,
        votes: Math.max(0, Number(q?.votes) || 0), answered: !!q?.answered,
      })).filter((q) => q.text);
    }
    // keep the last 30 occurrences
    const keep = Object.keys(questionsByDay).sort().slice(-30);
    const trimmed: Record<string, RecapQuestion[]> = {};
    keep.forEach((k) => { trimmed[k] = questionsByDay[k]; });
    const recap: Recap = { polls: polls.slice(-60), questions: current.questions, questionsByDay: trimmed };
    await this.prisma.meeting.update({ where: { id: base.id }, data: { recap: recap as any } });
    return { ok: true };
  }

  async saveAgenda(code: string, hostId: string, items: AgendaItem[]) {
    const m = await this.meetings.assertHost(code, hostId);
    const clean = items.slice(0, 30).map((i) => ({
      id: str(i.id, 40) || agendaId(), text: str(i.text, 150).trim(), done: !!i.done, ...(i.by ? { by: str(i.by, 60) } : {}),
    })).filter((i) => i.text);
    await this.prisma.meeting.update({ where: { id: m.id }, data: { agenda: clean as any } });
    return { agenda: clean };
  }

  async suggestAgenda(code: string, userId: string, text: string) {
    const m = await this.meetings.byCode(code);
    if (m.status === 'cancelled' || m.status === 'ended') throw new BadRequestException('This meeting is closed');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, displayName: true } });
    if (!user) throw new ForbiddenException();
    const isHost = m.hostId === userId;
    if (!isHost) {
      const invite = await this.prisma.meetingInvite.findUnique({
        where: { meetingId_email: { meetingId: m.id, email: user.email.toLowerCase() } },
      });
      if (!invite) throw new ForbiddenException('Only the host and invited people can add agenda points');
    }
    const agenda: AgendaItem[] = Array.isArray(m.agenda) ? (m.agenda as any) : [];
    if (agenda.length >= 30) throw new BadRequestException('The agenda is full (30 points)');
    const item: AgendaItem = { id: agendaId(), text: text.trim().slice(0, 150), done: false, ...(isHost ? {} : { by: user.displayName }) };
    const next = agenda.concat([item]);
    await this.prisma.meeting.update({ where: { id: m.id }, data: { agenda: next as any } });
    return { agenda: next };
  }
}
