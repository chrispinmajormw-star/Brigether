'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { Recurrence } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icons';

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

  return (
    <AppShell name={user?.displayName}>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{t('Create a meeting')}</h1>
      <p className="text-ink/60 mt-2 mb-8">{t('Start now or schedule it for later, and invite people by email.')}</p>

      {!meeting ? (
        <form onSubmit={create} className="card space-y-4 max-w-md mx-auto text-left">
          {error && <p role="alert" className="text-danger text-sm bg-danger/10 rounded-2xl px-4 py-2.5">{error}</p>}

          <label className="block">
            <span className="text-sm font-semibold">{t('Meeting name')}</span>
            <input className="input mt-1.5" placeholder={t('e.g. Monday team check-in')} maxLength={120}
              value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </label>

          <fieldset>
            <legend className="text-sm font-semibold mb-1.5">{t('When')}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['now', 'later'] as const).map((opt) => (
                <button key={opt} type="button" onClick={() => setWhen(opt)} aria-pressed={when === opt}
                  className={`rounded-full py-2.5 text-sm font-semibold border transition ${when === opt ? 'bg-ink text-white border-ink' : 'bg-white border-sand hover:border-ink/30'}`}>
                  {opt === 'now' ? t('Start now') : t('Schedule for later')}
                </button>
              ))}
            </div>
          </fieldset>

          {when === 'later' && (
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <label className="block">
                <span className="text-sm font-semibold">{t('Date and time')}</span>
                <input type="datetime-local" className="input mt-1.5" min={minStart}
                  value={start} onChange={(e) => setStart(e.target.value)} required />
              </label>
              <label className="block col-span-2 order-last">
                <span className="text-sm font-semibold">{t('Repeats')}</span>
                <select className="input mt-1.5" value={repeat} onChange={(e) => setRepeat(e.target.value as '' | Recurrence)}>
                  <option value="">{t('Does not repeat')}</option>
                  <option value="weekly">{t('Every week')}</option>
                  <option value="biweekly">{t('Every 2 weeks')}</option>
                  <option value="monthly">{t('Every month')}</option>
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-semibold">{t('Length')}</span>
                <select className="input mt-1.5" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                  {DURATIONS.map((d) => <option key={d} value={d}>{d < 60 ? t('{n} min', { n: d }) : t('{n} hr', { n: d / 60 })}</option>)}
                </select>
              </label>
            </div>
          )}

          <label className="block">
            <span className="text-sm font-semibold">{t('Invite people')} <span className="font-normal text-ink/50">{t('(optional)')}</span></span>
            <textarea className="input mt-1.5 min-h-[88px]" placeholder="name@example.com, another@example.com"
              value={emailsRaw} onChange={(e) => setEmailsRaw(e.target.value)} />
            <span className="block text-xs text-ink/50 mt-1">
              {emails.length === 0
                ? t('Separate addresses with commas or new lines.')
                : when === 'later'
                  ? t('{n} will get an email invite and a reminder 15 minutes before.', { n: emails.length })
                  : t('{n} will get an email invite.', { n: emails.length })}
              {badEmails.length > 0 && <span className="text-danger"> {t('{n} invalid.', { n: badEmails.length })}</span>}
            </span>
          </label>

          <label className="block">
            <span className="text-sm font-semibold">{t('Agenda')} <span className="font-normal text-ink/50">{t('(optional, one point per line)')}</span></span>
            <textarea className="input mt-1.5 min-h-[88px]" placeholder={t('Welcome and introductions\nBudget update\nNext steps')}
              value={agendaRaw} onChange={(e) => setAgendaRaw(e.target.value)} />
            {agendaPoints.length > 0 && (
              <span className="block text-xs text-ink/50 mt-1">{t('{n} points. People you invite with a Brigether account can add to it.', { n: agendaPoints.length })}</span>
            )}
          </label>

          <button className="btn-accent w-full" disabled={busy}>
            <Icon name="video" /> {busy ? t('Creating...') : when === 'later' ? t('Schedule meeting') : t('Create meeting')}
          </button>
        </form>
      ) : (
        <div className="card space-y-5 max-w-md mx-auto">
          <div>
            <p className="text-sm text-ink/50">{scheduled ? t('Your meeting is scheduled') : t('Your meeting is ready')}</p>
            <h2 className="text-xl font-extrabold">{meeting.title}</h2>
            {scheduled && <p className="text-sm font-semibold mt-1">{formatWhen(meeting.scheduledStart)}</p>}
            {meeting.recurrence && (
              <p className="text-xs text-ink/55 mt-0.5">
                {t('Repeats {when} with the same link', { when: meeting.recurrence === 'weekly' ? t('every week') : meeting.recurrence === 'biweekly' ? t('every 2 weeks') : t('every month') })}
              </p>
            )}
          </div>
          <div className="bg-sand rounded-2xl py-5">
            <p className="text-xs uppercase tracking-widest text-ink/50">{t('Meeting code')}</p>
            <p className="font-mono text-3xl font-bold tracking-[0.3em] mt-1">{meeting.code}</p>
          </div>
          {invitedCount > 0 && (
            <p className="text-sm bg-brand-soft rounded-2xl px-4 py-2.5">
              {t('Invitations are on their way to {n} people.', { n: invitedCount })}
              {scheduled && ' ' + t('Everyone gets a reminder 15 minutes before it starts.')}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button onClick={copy} className="btn-secondary !px-3">
              <Icon name={copied ? 'check' : 'copy'} className="w-4 h-4" /> {copied ? t('Copied') : t('Copy link')}
            </button>
            <a className="btn-secondary !px-3" target="_blank" rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`Join my Brigether meeting "${meeting.title}"${scheduled ? ` on ${formatWhen(meeting.scheduledStart)}` : ''}: ${inviteLink(meeting.code)} (code ${meeting.code})`)}`}>
              {t('Share on WhatsApp')}
            </a>
          </div>
          <button className="btn-accent w-full" onClick={() => router.push(`/meeting/lobby?code=${meeting.code}`)}>
            {scheduled ? t('Open the lobby') : t('Enter the meeting')}
          </button>
          <button className="text-sm text-ink/60 underline" onClick={reset}>
            {t('Create another')}
          </button>
          {process.env.NEXT_PUBLIC_DEMO === 'true' && (
            <p className="text-xs text-ink/50">{t('Demo mode: no emails are sent, and guests can only join from this same browser.')}</p>
          )}
        </div>
      )}
    </AppShell>
  );
}
