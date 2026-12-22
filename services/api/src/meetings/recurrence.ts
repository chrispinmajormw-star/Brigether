import { PrismaService } from '../common/prisma.service';

const HOUR = 60 * 60 * 1000;

/** Next start of a repeating meeting after `after`, keeping the same weekday (or day of month) and time. */
export function nextOccurrence(start: Date, recurrence: string, after: Date): Date {
  if (recurrence === 'monthly') {
    // Same day each month; in shorter months use the last day (31 Jan -> 28/29 Feb -> 31 Mar).
    for (let n = 0; n < 1200; n++) {
      const y = start.getUTCFullYear();
      const mo = start.getUTCMonth() + n;
      const lastDay = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
      const d = new Date(Date.UTC(y, mo, Math.min(start.getUTCDate(), lastDay),
        start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds()));
      if (d.getTime() > after.getTime()) return d;
    }
    return start;
  }
  const step = (recurrence === 'biweekly' ? 14 : 7) * 24 * 60 * 60 * 1000;
  const behind = after.getTime() - start.getTime();
  const k = behind < 0 ? 0 : Math.floor(behind / step) + 1;
  return new Date(start.getTime() + k * step);
}

/**
 * Repeating meetings whose latest occurrence is over move on to the next one:
 * new date, reminder re-armed, agenda ticks cleared. Cancelled series are left alone.
 */
export async function rollForwardDue(prisma: PrismaService) {
  const now = new Date();
  const due = await prisma.meeting.findMany({
    where: { recurrence: { not: null }, status: { not: 'cancelled' }, scheduledStart: { not: null, lt: new Date(now.getTime() - HOUR) } },
    select: { id: true, scheduledStart: true, scheduledEnd: true, recurrence: true, agenda: true },
    take: 50,
  });
  for (const d of due as any[]) {
    const start = d.scheduledStart as Date;
    const length = d.scheduledEnd ? (d.scheduledEnd as Date).getTime() - start.getTime() : HOUR;
    if (start.getTime() + length > now.getTime()) continue; // still running
    const next = nextOccurrence(start, String(d.recurrence), new Date(now.getTime() - length));
    const agenda = Array.isArray(d.agenda) ? (d.agenda as any[]).map((a) => ({ ...a, done: false })) : undefined;
    await prisma.meeting.update({
      where: { id: d.id },
      data: {
        scheduledStart: next,
        scheduledEnd: new Date(next.getTime() + length),
        reminderSentAt: null,
        status: 'scheduled',
        ...(agenda ? { agenda: agenda as any } : {}),
      },
    });
  }
}
