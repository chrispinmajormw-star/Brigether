// Builds the invitation / reminder emails and the .ics calendar attachment.

export interface MeetingForEmail {
  id: string;
  code: string;
  title: string;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  timezone: string;
  recurrence?: string | null;
}

const REPEATS: Record<string, string> = { weekly: 'Every week', biweekly: 'Every 2 weeks', monthly: 'Every month' };

export interface EmailContext {
  meeting: MeetingForEmail;
  hostName: string;
  hostEmail: string;
  joinUrl: string;
}

const DEFAULT_TZ = 'Africa/Blantyre';

export function joinUrlFor(code: string): string {
  const base = (process.env.WEB_URL ?? 'https://brigether.cc.cd').replace(/\/+$/, '');
  return `${base}/meeting/lobby/?code=${encodeURIComponent(code)}`;
}

function endOf(m: MeetingForEmail): Date | null {
  if (!m.scheduledStart) return null;
  return m.scheduledEnd ?? new Date(m.scheduledStart.getTime() + 60 * 60 * 1000);
}

export function formatWhen(date: Date, timeZone: string): string {
  const opts: Intl.DateTimeFormatOptions = {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  };
  try {
    return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: DEFAULT_TZ }).format(date);
  }
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function layout(heading: string, intro: string, rows: [string, string][], ctx: EmailContext, showJoin = true): string {
  const rowHtml = rows
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#6b6259;font-size:14px">${escHtml(k)}</td><td style="padding:4px 0;font-size:14px;font-weight:600">${escHtml(v)}</td></tr>`)
    .join('');
  return `<!doctype html><html><body style="margin:0;background:#FAF6EF;font-family:'Plus Jakarta Sans',Segoe UI,Roboto,Arial,sans-serif;color:#17130F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;padding:32px">
<tr><td>
<p style="margin:0 0 4px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#F4631E;font-weight:700">Brigether</p>
<h1 style="margin:0 0 12px;font-size:22px">${escHtml(heading)}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5">${intro}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px">${rowHtml}</table>
${showJoin ? `<a href="${escHtml(ctx.joinUrl)}" style="display:inline-block;background:#F4631E;color:#17130F;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:999px">Join meeting</a>
<p style="margin:24px 0 0;font-size:12px;color:#8a8178">Or open this link: <a href="${escHtml(ctx.joinUrl)}" style="color:#D94E0E">${escHtml(ctx.joinUrl)}</a><br>Meeting code: <strong>${escHtml(ctx.meeting.code)}</strong></p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
}

function rowsFor(ctx: EmailContext): [string, string][] {
  const m = ctx.meeting;
  const rows: [string, string][] = [['Meeting', m.title]];
  if (m.scheduledStart) rows.push(['When', formatWhen(m.scheduledStart, m.timezone)]);
  const end = endOf(m);
  if (m.scheduledStart && end) {
    rows.push(['Duration', `${Math.round((end.getTime() - m.scheduledStart.getTime()) / 60000)} minutes`]);
  }
  if (m.recurrence && REPEATS[m.recurrence]) rows.push(['Repeats', REPEATS[m.recurrence]]);
  rows.push(['Host', `${ctx.hostName} (${ctx.hostEmail})`]);
  rows.push(['Code', m.code]);
  return rows;
}

function textBody(lines: string[], ctx: EmailContext): string {
  const rows = rowsFor(ctx).map(([k, v]) => `${k}: ${v}`);
  return [...lines, '', ...rows, '', `Join: ${ctx.joinUrl}`, '', '- Brigether'].join('\n');
}

export function inviteEmail(ctx: EmailContext) {
  const m = ctx.meeting;
  const scheduled = !!m.scheduledStart;
  const subject = scheduled
    ? `Invitation: ${m.title} - ${formatWhen(m.scheduledStart!, m.timezone)}`
    : `${ctx.hostName} invited you to "${m.title}"`;
  const intro = scheduled
    ? `<strong>${escHtml(ctx.hostName)}</strong> has invited you to a Brigether meeting. You'll get a reminder 15 minutes before it starts.`
    : `<strong>${escHtml(ctx.hostName)}</strong> has invited you to join a Brigether meeting now.`;
  return {
    subject,
    html: layout("You're invited", intro, rowsFor(ctx), ctx),
    text: textBody([`${ctx.hostName} has invited you to a Brigether meeting.`], ctx),
  };
}

export function reminderEmail(ctx: EmailContext) {
  const m = ctx.meeting;
  const subject = `Starting soon: ${m.title}`;
  const intro = `Your meeting with <strong>${escHtml(ctx.hostName)}</strong> starts in about 15 minutes.`;
  return {
    subject,
    html: layout('Starting in 15 minutes', intro, rowsFor(ctx), ctx),
    text: textBody([`Reminder: "${m.title}" starts in about 15 minutes.`], ctx),
  };
}

export function cancelEmail(ctx: EmailContext) {
  const m = ctx.meeting;
  const when = m.scheduledStart ? ` - ${formatWhen(m.scheduledStart, m.timezone)}` : '';
  return {
    subject: `Cancelled: ${m.title}${when}`,
    html: layout('Meeting cancelled', `<strong>${escHtml(ctx.hostName)}</strong> has cancelled this meeting. You don't need to join.`, rowsFor(ctx), ctx, false),
    text: [`${ctx.hostName} has cancelled "${m.title}". You don't need to join.`, '', ...rowsFor(ctx).map(([k, v]) => `${k}: ${v}`), '', '- Brigether'].join('\n'),
  };
}

// ---------- iCalendar (.ics) ----------

function icsDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function icsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function fold(line: string): string {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 73) {
    parts.push(rest.slice(0, 73));
    rest = ' ' + rest.slice(73);
  }
  parts.push(rest);
  return parts.join('\r\n');
}

/** Returns a base64 .ics invite, or null for meetings with no start time. */
export function icsInvite(ctx: EmailContext, attendeeEmail: string): string | null {
  return buildIcs(ctx, attendeeEmail, false);
}

/** Same event (same UID), marked cancelled so calendars remove it. */
export function icsCancel(ctx: EmailContext, attendeeEmail: string): string | null {
  return buildIcs(ctx, attendeeEmail, true);
}

function buildIcs(ctx: EmailContext, attendeeEmail: string, cancelled: boolean): string | null {
  const m = ctx.meeting;
  const end = endOf(m);
  if (!m.scheduledStart || !end) return null;
  const lines = [
    'BEGIN:VCALENDAR',
    'PRODID:-//Brigether//Meetings//EN',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    cancelled ? 'METHOD:CANCEL' : 'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${m.id}@brigether`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(m.scheduledStart)}`,
    `DTEND:${icsDate(end)}`,
    ...(m.recurrence === 'weekly' ? ['RRULE:FREQ=WEEKLY'] : m.recurrence === 'biweekly' ? ['RRULE:FREQ=WEEKLY;INTERVAL=2'] : m.recurrence === 'monthly' ? ['RRULE:FREQ=MONTHLY'] : []),
    `SUMMARY:${icsText(m.title)}`,
    `DESCRIPTION:${icsText(`Join: ${ctx.joinUrl}\nMeeting code: ${m.code}`)}`,
    `LOCATION:${icsText(ctx.joinUrl)}`,
    `URL:${ctx.joinUrl}`,
    `ORGANIZER;CN=${icsText(ctx.hostName)}:mailto:${ctx.hostEmail}`,
    `ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${attendeeEmail}`,
    cancelled ? 'SEQUENCE:1' : 'SEQUENCE:0',
    cancelled ? 'STATUS:CANCELLED' : 'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(m.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return Buffer.from(lines.map(fold).join('\r\n') + '\r\n', 'utf8').toString('base64');
}
