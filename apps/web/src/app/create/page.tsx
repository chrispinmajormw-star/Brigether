'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { Recurrence } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icons';
import { GroupLabel, Panel, PanelHeader } from '@/components/Panel';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DURATIONS = [15, 30, 45, 60, 90, 120];

function inviteLink(code: string) {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return `${window.location.origin}${base}/meeting/lobby/?code=${code}`;
}

function parseEmails(raw: string): string[] {
  return Array.from(new Set(raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean)));
}

/** "YYYY-MM-DDTHH:mm" in the browser's local time, for <input type="datetime-local">. */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

export default function CreatePage() {
  const t = useT();
  const { user, loading } = useAuth(true);
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [start, setStart] = useState('');
  const [duration, setDuration] = useState(60);
  const [emailsRaw, setEmailsRaw] = useState('');
  const [agendaRaw, setAgendaRaw] = useState('');
  const [repeat, setRepeat] = useState<'' | Recurrence>('');
  const [meeting, setMeeting] = useState<any>(null);
  const [invitedCount, setInvitedCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emails = useMemo(() => parseEmails(emailsRaw), [emailsRaw]);
  const badEmails = emails.filter((e) => !EMAIL_RE.test(e));
  const agendaPoints = useMemo(
    () => agendaRaw.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).slice(0, 20),
    [agendaRaw],
  );
  const minStart = useMemo(() => toLocalInput(new Date(Date.now() + 5 * 60 * 1000)), []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (badEmails.length) {
      setError(t('Check these email addresses: {list}', { list: badEmails.join(', ') }));
      return;
    }
    if (emails.length > 50) {
      setError(t('You can invite up to 50 people at a time.'));
      return;
    }
    let scheduledStart: string | undefined;
    let scheduledEnd: string | undefined;
    if (when === 'later') {
      if (!start) { setError(t('Pick a date and time for the meeting.')); return; }
      const s = new Date(start);
      if (Number.isNaN(s.getTime()) || s.getTime() < Date.now() + 60 * 1000) {
        setError(t('Pick a time in the future.'));
        return;
      }
      scheduledStart = s.toISOString();
      scheduledEnd = new Date(s.getTime() + duration * 60 * 1000).toISOString();
    }
    setBusy(true);
    try {
      const m = await api.createMeeting({
        title: title.trim() || t('New meeting'),
        scheduledStart,
        scheduledEnd,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        invitees: emails.length ? emails : undefined,
        agenda: agendaPoints.length ? agendaPoints : undefined,
        recurrence: when === 'later' && repeat ? repeat : undefined,
      });
      setInvitedCount(emails.length);
      setMeeting(m);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteLink(meeting.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  function reset() {
    setMeeting(null); setTitle(''); setWhen('now'); setStart(''); setDuration(60);
    setEmailsRaw(''); setInvitedCount(0); setAgendaRaw(''); setRepeat('');
  }

  if (loading) return <AppShell><p className="text-ink/50">{t('Loading...')}</p></AppShell>;

  const scheduled = !!meeting?.scheduledStart;
  const repeatText = (r: string) => (r === 'weekly' ? t('every week') : r === 'biweekly' ? t('every 2 weeks') : t('every month'));
  const lengthText = (d: number) => (d < 60 ? t('{n} min', { n: d }) : t('{n} hr', { n: d / 60 }));
  const whenSummary = when === 'now'
    ? t('Right now')
    : start ? formatWhen(new Date(start).toISOString()) : t('Pick a date and time');

  if (meeting) {
    return (
      <AppShell name={user?.displayName}>
        <Panel>
          <PanelHeader icon="check" eyebrow={scheduled ? t('Your meeting is scheduled') : t('Your meeting is ready')} title={meeting.title}
            subtitle={scheduled ? <>{formatWhen(meeting.scheduledStart)}{meeting.recurrence && <> · {t('Repeats {when} with the same link', { when: repeatText(meeting.recurrence) })}</>}</> : undefined} />
          <div className="grid gap-6 p-5 sm:p-8 md:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="space-y-4">
              <div className="rounded-3xl bg-sand py-7 text-center">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45">{t('Meeting code')}</p>
                <p className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.3em] mt-1">{meeting.code}</p>
                <p className="text-xs text-ink/50 mt-2 px-4 truncate">{inviteLink(meeting.code).replace(/^https?:\/\//, '')}</p>
              </div>
              {invitedCount > 0 && (
                <div className="rounded-2xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm flex items-start gap-3">
                  <Icon name="send" className="w-4 h-4 mt-0.5 text-brand-dark shrink-0" />
                  <span>
                    {t('Invitations are on their way to {n} people.', { n: invitedCount })}
                    {scheduled && ' ' + t('Everyone gets a reminder 15 minutes before it starts.')}
                  </span>
                </div>
              )}
              {process.env.NEXT_PUBLIC_DEMO === 'true' && (
                <p className="text-xs text-ink/50">{t('Demo mode: no emails are sent, and guests can only join from this same browser.')}</p>
              )}
            </div>
            <div className="space-y-2.5">
              <GroupLabel>{t('Next')}</GroupLabel>
              <button className="btn-accent w-full" onClick={() => router.push(`/meeting/lobby?code=${meeting.code}`)}>
                <Icon name="video" className="w-4 h-4" /> {scheduled ? t('Open the lobby') : t('Enter the meeting')}
              </button>
              <button onClick={copy} className="btn-secondary w-full">
                <Icon name={copied ? 'check' : 'copy'} className="w-4 h-4" /> {copied ? t('Copied') : t('Copy link')}
              </button>
              <a className="btn-secondary w-full" target="_blank" rel="noreferrer"
                href={`https://wa.me/?text=${encodeURIComponent(`Join my Brigether meeting "${meeting.title}"${scheduled ? ` on ${formatWhen(meeting.scheduledStart)}` : ''}: ${inviteLink(meeting.code)} (code ${meeting.code})`)}`}>
                <Icon name="chat" className="w-4 h-4" /> {t('Share on WhatsApp')}
              </a>
              <div className="flex justify-between pt-2 text-sm">
                <button className="font-semibold text-ink/60 underline" onClick={reset}>{t('Create another')}</button>
                <button className="font-semibold text-ink/60 underline" onClick={() => router.push('/dashboard')}>{t('Dashboard')}</button>
              </div>
            </div>
          </div>
        </Panel>
      </AppShell>
    );
  }

  const option = (on: boolean) => `text-left rounded-2xl border px-4 py-3.5 flex items-center gap-3 transition ${on ? 'bg-brand/10 border-brand/40' : 'bg-white border-ink/10 hover:border-ink/30'}`;
  const chip = (on: boolean) => `h-9 px-3.5 rounded-full text-sm font-semibold border transition ${on ? 'bg-ink text-white border-ink' : 'bg-white border-ink/10 hover:border-ink/30'}`;

  return (
    <AppShell name={user?.displayName}>
      <Panel>
        <PanelHeader icon="clock" title={t('Create a meeting')} subtitle={t('Start now or schedule it for later, and invite people by email.')} />
        <form onSubmit={create} className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="p-5 sm:p-8 space-y-7 min-w-0">
            {error && <p role="alert" className="text-danger text-sm bg-danger/10 rounded-2xl px-4 py-2.5">{error}</p>}

            <div>
              <GroupLabel>{t('Meeting name')}</GroupLabel>
              <input className="input" placeholder={t('e.g. Monday team check-in')} maxLength={120} aria-label={t('Meeting name')}
                value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
            </div>

            <fieldset>
              <legend><GroupLabel>{t('When')}</GroupLabel></legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(['now', 'later'] as const).map((opt) => (
                  <button key={opt} type="button" onClick={() => setWhen(opt)} aria-pressed={when === opt} className={option(when === opt)}>
                    <span className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 ${when === opt ? 'bg-white text-brand-dark' : 'bg-sand text-ink/70'}`}>
                      <Icon name={opt === 'now' ? 'video' : 'clock'} className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-[15px] leading-tight">{opt === 'now' ? t('Start now') : t('Schedule for later')}</span>
                      <span className="block text-[13px] text-ink/55 mt-0.5">{opt === 'now' ? t('Get a code and go in straight away') : t('Pick a time; invitees get a reminder')}</span>
                    </span>
                  </button>
                ))}
              </div>

              {when === 'later' && (
                <div className="mt-4 rounded-2xl bg-cream/70 border border-ink/5 p-4 space-y-4">
                  <label className="block">
                    <span className="text-sm font-semibold">{t('Date and time')}</span>
                    <input type="datetime-local" className="input mt-1.5" min={minStart}
                      value={start} onChange={(e) => setStart(e.target.value)} required />
                  </label>
                  <div>
                    <p className="text-sm font-semibold mb-1.5">{t('Length')}</p>
                    <div className="flex flex-wrap gap-2" role="group" aria-label={t('Length')}>
                      {DURATIONS.map((d) => (
                        <button key={d} type="button" onClick={() => setDuration(d)} aria-pressed={duration === d} className={chip(duration === d)}>{lengthText(d)}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold mb-1.5">{t('Repeats')}</p>
                    <div className="flex flex-wrap gap-2" role="group" aria-label={t('Repeats')}>
                      {([['', t('Does not repeat')], ['weekly', t('Every week')], ['biweekly', t('Every 2 weeks')], ['monthly', t('Every month')]] as const).map(([v, label]) => (
                        <button key={v} type="button" onClick={() => setRepeat(v as '' | Recurrence)} aria-pressed={repeat === v} className={chip(repeat === v)}>{label}</button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </fieldset>

            <div>
              <GroupLabel>{t('Invite people')} <span className="normal-case tracking-normal font-semibold">{t('(optional)')}</span></GroupLabel>
              <textarea className="input min-h-[88px]" placeholder="name@example.com, another@example.com" aria-label={t('Invite people')}
                value={emailsRaw} onChange={(e) => setEmailsRaw(e.target.value)} />
              {emails.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {emails.slice(0, 30).map((e) => {
                    const bad = !EMAIL_RE.test(e);
                    return (
                      <span key={e} className={`text-xs font-semibold rounded-full px-2.5 py-1 ${bad ? 'bg-danger/10 text-danger' : 'bg-sand text-ink/75'}`}>{e}</span>
                    );
                  })}
                  {emails.length > 30 && <span className="text-xs text-ink/50 px-1 py-1">+{emails.length - 30}</span>}
                </div>
              )}
              <p className="text-xs text-ink/50 mt-1.5">
                {emails.length === 0
                  ? t('Separate addresses with commas or new lines.')
                  : when === 'later'
                    ? t('{n} will get an email invite and a reminder 15 minutes before.', { n: emails.length })
                    : t('{n} will get an email invite.', { n: emails.length })}
                {badEmails.length > 0 && <span className="text-danger"> {t('{n} invalid.', { n: badEmails.length })}</span>}
              </p>
            </div>

            <div>
              <GroupLabel>{t('Agenda')} <span className="normal-case tracking-normal font-semibold">{t('(optional, one point per line)')}</span></GroupLabel>
              <textarea className="input min-h-[88px]" placeholder={t('Welcome and introductions\nBudget update\nNext steps')} aria-label={t('Agenda')}
                value={agendaRaw} onChange={(e) => setAgendaRaw(e.target.value)} />
              {agendaPoints.length > 0 && (
                <p className="text-xs text-ink/50 mt-1.5">{t('{n} points. People you invite with a Brigether account can add to it.', { n: agendaPoints.length })}</p>
              )}
            </div>
          </div>

          {/* Live summary of what will be created, with the button */}
          <aside className="border-t lg:border-t-0 lg:border-l border-ink/5 bg-cream/60 p-5 sm:p-8">
            <div className="lg:sticky lg:top-6 space-y-4">
              <GroupLabel>{t('Summary')}</GroupLabel>
              <dl className="rounded-2xl bg-white border border-ink/10 divide-y divide-ink/5 text-sm">
                {([
                  ['video', t('Name'), title.trim() || t('New meeting')],
                  ['clock', t('When'), whenSummary],
                  ...(when === 'later' ? [['clock', t('Length'), lengthText(duration)], ['agenda', t('Repeats'), repeat ? repeatText(repeat) : t('Does not repeat')]] : []),
                  ['users', t('Invited'), emails.length ? t('{n} people', { n: emails.length }) : t('Nobody yet')],
                  ['agenda', t('Agenda'), agendaPoints.length ? t('{n} points', { n: agendaPoints.length }) : t('None')],
                ] as [string, string, string][]).map(([icon, k, v]) => (
                  <div key={k} className="flex items-center gap-3 px-3.5 py-2.5">
                    <Icon name={icon} className="w-3.5 h-3.5 text-ink/40 shrink-0" />
                    <dt className="text-ink/55 w-20 shrink-0">{k}</dt>
                    <dd className="font-semibold min-w-0 break-words">{v}</dd>
                  </div>
                ))}
              </dl>
              <button className="btn-accent w-full" disabled={busy}>
                <Icon name="video" /> {busy ? t('Creating...') : when === 'later' ? t('Schedule meeting') : t('Create meeting')}
              </button>
              <p className="text-xs text-ink/50">{t('You can share the link and code on the next screen.')}</p>
            </div>
          </aside>
        </form>
      </Panel>
    </AppShell>
  );
}
