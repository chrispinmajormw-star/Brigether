'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { AgendaItem, InvitedMeeting } from '@/lib/api';
import { AgendaList } from '@/components/AgendaPanel';
import { useT } from '@/lib/i18n';
import type { T } from '@/lib/i18n';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Door } from '@/components/Door';
import { Icon } from '@/components/Icons';

function greeting(t: T) {
  const h = new Date().getHours();
  return h < 12 ? t('Good morning') : h < 18 ? t('Good afternoon') : t('Good evening');
}

const HOUR = 60 * 60 * 1000;
const startOf = (m: any) => new Date(m.scheduledStart).getTime();
const endOf = (m: any) => (m.scheduledEnd ? new Date(m.scheduledEnd).getTime() : startOf(m) + HOUR);

function whenText(m: any, t: T): { main: string; hint: string } {
  const start = new Date(m.scheduledStart);
  const main = start.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const mins = Math.round((start.getTime() - Date.now()) / 60000);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(start); day.setHours(0, 0, 0, 0);
  const days = Math.round((day.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  let hint = '';
  if (mins <= 0) hint = t('Happening now');
  else if (mins < 60) hint = t('Starts in {n} min', { n: mins });
  else if (days === 0) hint = t('Today, in {n} h', { n: Math.round(mins / 60) });
  else if (days === 1) hint = t('Tomorrow');
  else hint = t('In {n} days', { n: days });
  return { main, hint };
}

/* Agenda on an upcoming meeting card: see the points, and add one (host or invited). */
function AgendaBox({ code, items, onChanged }: { code: string; items: AgendaItem[]; onChanged: (a: AgendaItem[]) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setErr(null);
    try {
      const r = await api.suggestAgenda(code, text.trim());
      onChanged(r.agenda);
      setText('');
    } catch (e: any) { setErr(e.message ?? t('Could not add it')); }
    finally { setBusy(false); }
  }

  return (
    <div className="mt-2">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="text-xs font-semibold inline-flex items-center gap-1 text-ink/70 hover:text-ink">
        <Icon name="agenda" className="w-3.5 h-3.5" /> {items.length ? t('Agenda ({n})', { n: items.length }) : t('Add an agenda')}
        <Icon name="chevronDown" className={`w-3.5 h-3.5 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <AgendaList items={items} canEdit={false} />
          <form onSubmit={add} className="flex gap-2">
            <input className="input !py-2 text-sm" value={text} maxLength={150} placeholder={t('Suggest a point')} aria-label={t('Suggest an agenda point')}
              onChange={(e) => setText(e.target.value)} />
            <button className="h-10 px-3 rounded-full bg-ink text-white text-xs font-semibold shrink-0 disabled:opacity-40" disabled={busy || !text.trim()}>
              {busy ? t('Adding...') : t('Add')}
            </button>
          </form>
          {err && <p className="text-xs text-danger">{err}</p>}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const t = useT();
  if (status === 'cancelled') return <span className="text-[11px] font-bold bg-danger/10 text-danger rounded-full px-2 py-0.5">{t('Cancelled')}</span>;
  if (status === 'ended') return <span className="text-[11px] font-bold bg-ink/10 text-ink/60 rounded-full px-2 py-0.5">{t('Ended')}</span>;
  return null;
}

export default function DashboardPage() {
  const t = useT();
  const { user, loading } = useAuth(true);
  const router = useRouter();
  const [meetings, setMeetings] = useState<any[]>([]);
  const [invited, setInvited] = useState<InvitedMeeting[]>([]);
  const [answering, setAnswering] = useState<string | null>(null);
  const [room, setRoom] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    api.myMeetings().then(setMeetings).catch(() => {});
    api.invitedMeetings().then(setInvited).catch(() => {});
    api.getRoom().then((r) => setRoom(r.code)).catch(() => setRoom(null));
  }, [user]);

  /* Refresh "starts in" labels every minute. */
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  async function startMeeting(title: string) {
    setBusy(true);
    try {
      const m = await api.createMeeting({ title });
      router.push(`/meeting/lobby?code=${m.code}`);
    } catch (err: any) { alert(err.message); }
    finally { setBusy(false); }
  }

  async function copyLink(c: string) {
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    const link = `${window.location.origin}${base}/meeting/lobby/?code=${c}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(c);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  }

  async function cancelMeeting(m: any) {
    const n = m.invites?.length ?? 0;
    const msg = [
      t('Cancel "{title}"?', { title: m.title }),
      n > 0 ? t('Everyone you invited ({n}) will get a cancellation email.', { n }) : '',
      m.recurrence ? t('This cancels every future meeting in the series.') : '',
    ].filter(Boolean).join(' ');
    if (!window.confirm(msg)) return;
    setCancelling(m.code);
    try {
      await api.cancelMeeting(m.code);
      setMeetings((list) => list.map((x) => (x.code === m.code ? { ...x, status: 'cancelled' } : x)));
    } catch (err: any) {
      alert(err.message ?? t('Could not cancel the meeting'));
    } finally {
      setCancelling(null);
    }
  }

  async function answer(m: InvitedMeeting, response: 'going' | 'declined') {
    setAnswering(m.code);
    try {
      await api.rsvp(m.code, response);
      setInvited((list) => list.map((x) => {
        if (x.code !== m.code) return x;
        const counts = { ...x.counts };
        if (x.myResponse === 'going') counts.going--;
        if (x.myResponse === 'declined') counts.declined--;
        if (response === 'going') counts.going++; else counts.declined++;
        return { ...x, myResponse: response, counts };
      }));
    } catch (err: any) {
      alert(err.message ?? t('Could not save your answer'));
    } finally {
      setAnswering(null);
    }
  }

  if (loading) return <AppShell><p className="text-ink/50">{t('Loading...')}</p></AppShell>;

  const now = Date.now();
  const hosted = meetings.filter((m) => !m.personal && m.status === 'scheduled' && m.scheduledStart && endOf(m) > now);
  const recent = meetings.filter((m) => !m.personal && !hosted.includes(m)).slice(0, 10);
  const roomLink = (c: string) => `${typeof window !== 'undefined' ? window.location.origin : ''}${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/r/?c=${c}`;
  async function copyRoom(c: string) {
    try { await navigator.clipboard.writeText(roomLink(c)); setCopied('room'); setTimeout(() => setCopied(null), 1500); } catch {}
  }
  const invitedSoon = invited.filter((m) => !m.scheduledStart || endOf(m) > now);
  const sortKey = (m: any) => (m.scheduledStart ? startOf(m) : 0); // happening-now invites first
  const upcoming: ({ kind: 'host'; m: any } | { kind: 'invited'; m: InvitedMeeting })[] = [
    ...hosted.map((m) => ({ kind: 'host' as const, m })),
    ...invitedSoon.map((m) => ({ kind: 'invited' as const, m })),
  ].sort((a, b) => sortKey(a.m) - sortKey(b.m));

  const roundBtn = 'w-10 h-10 rounded-full bg-sand grid place-items-center hover:bg-ink hover:text-white transition';

  return (
    <AppShell name={user?.displayName}>
      <div className="grid gap-12 lg:gap-10 lg:grid-cols-2 lg:items-start">
      <div className="lg:sticky lg:top-28">
      <p className="text-ink/50 font-medium">{greeting(t)}</p>
      <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mt-1">{user?.displayName}</h1>
      <p className="text-ink/60 mt-3 mb-8">{t('Who are you meeting today?')}</p>

      <div className="lg:[&>div]:max-w-none">
        <Door busy={busy} onStart={startMeeting} />
      </div>
      <button onClick={() => router.push('/create')} className="mt-5 text-sm font-semibold text-ink/60 underline hover:text-ink">
        {t('Schedule a meeting or invite people by email')}
      </button>
      </div>

      <div className="space-y-12">
        {room !== undefined && (
          <section className="text-left max-w-md mx-auto lg:max-w-none" aria-labelledby="h-room">
            {room ? (
              <div className="bg-ink text-white rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p id="h-room" className="text-[11px] font-bold uppercase tracking-widest text-white/50">{t('Your personal room')}</p>
                  <p className="font-mono tracking-widest font-bold truncate">{room}</p>
                  <p className="text-xs text-white/50 truncate">{roomLink(room).replace(/^https?:\/\//, '')}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => copyRoom(room)} aria-label={t('Copy your room link')} title={t('Copy your room link')}
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center">
                    <Icon name={copied === 'room' ? 'check' : 'copy'} className="w-4 h-4" />
                  </button>
                  <button onClick={() => router.push(`/meeting/summary?code=${room}`)} aria-label={t('Summary')} title={t('Summary')}
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center">
                    <Icon name="summary" className="w-4 h-4" />
                  </button>
                  <button onClick={() => router.push(`/meeting/lobby?code=${room}`)} className="h-10 px-4 rounded-full bg-brand text-ink text-sm font-bold">{t('Open')}</button>
                </div>
              </div>
            ) : (
              <button onClick={() => router.push('/settings')} className="w-full text-left bg-white border border-dashed border-ink/20 rounded-2xl p-4 hover:border-ink/40">
                <p id="h-room" className="font-semibold text-sm inline-flex items-center gap-2"><Icon name="door" className="w-4 h-4" /> {t('Get your personal room')}</p>
                <p className="text-xs text-ink/55 mt-0.5">{t('One permanent link that always opens your meeting. Set it up in Settings.')}</p>
              </button>
            )}
          </section>
        )}


      {upcoming.length > 0 && (
        <section className="text-left max-w-md mx-auto lg:max-w-none" aria-labelledby="h-upcoming">
          <h2 id="h-upcoming" className="text-center lg:text-left text-sm font-bold uppercase tracking-widest text-ink/40 mb-4">{t('Upcoming')}</h2>
          <ul className="space-y-2">
            {upcoming.map((item) => {
              const m: any = item.m;
              const w = m.scheduledStart ? whenText(m, t) : { main: t('Started without a set time'), hint: t('Happening now') };
              const responses = item.kind === 'host'
                ? {
                    invited: m.invites?.length ?? 0,
                    going: (m.invites ?? []).filter((i: any) => i.response === 'going').length,
                    declined: (m.invites ?? []).filter((i: any) => i.response === 'declined').length,
                  }
                : m.counts;
              return (
                <li key={`${item.kind}-${m.id}`} className={`bg-white border rounded-2xl p-3 pl-4 ${item.kind === 'invited' ? 'border-brand/40' : 'border-ink/10'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {item.kind === 'invited' && (
                        <p className="text-[11px] font-bold uppercase tracking-wider text-brand-dark">{t('Invited by {name}', { name: m.hostName })}</p>
                      )}
                      <p className="font-semibold truncate">{m.title}</p>
                      <p className="text-sm">{w.main}</p>
                      <p className="text-xs text-ink/50 mt-0.5">
                        <span className={w.hint === t('Happening now') ? 'text-brand-dark font-semibold' : ''}>{w.hint}</span>
                        {m.recurrence && <> · {m.recurrence === 'weekly' ? t('every week') : m.recurrence === 'biweekly' ? t('every 2 weeks') : t('every month')}</>}
                        {responses.invited > 0 && (
                          <> · {t('{going} going of {invited}', { going: responses.going, invited: responses.invited })}{responses.declined > 0 ? ` · ${t("{n} can't come", { n: responses.declined })}` : ''}</>
                        )}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => copyLink(m.code)} aria-label={t('Copy invite link')} title={t('Copy invite link')} className={roundBtn}>
                        <Icon name={copied === m.code ? 'check' : 'copy'} className="w-4 h-4" />
                      </button>
                      <button onClick={() => router.push(`/meeting/lobby?code=${m.code}`)} className="btn-primary !py-2 !px-5 text-sm">
                        {item.kind === 'host' ? t('Start') : t('Join')}
                      </button>
                    </div>
                  </div>

                  {item.kind === 'host' ? (
                    <button onClick={() => cancelMeeting(m)} disabled={cancelling === m.code}
                      className="mt-2 text-xs font-semibold text-danger underline disabled:opacity-50">
                      {cancelling === m.code ? t('Cancelling...') : t('Cancel meeting')}
                    </button>
                  ) : (
                    <div className="mt-2 flex items-center gap-2" role="group" aria-label={t('Will you attend?')}>
                      <span className="text-xs text-ink/55 mr-1">{t('Will you attend?')}</span>
                      {(['going', 'declined'] as const).map((r) => {
                        const on = m.myResponse === r;
                        return (
                          <button key={r} onClick={() => answer(m, r)} disabled={answering === m.code} aria-pressed={on}
                            className={`h-8 px-3 rounded-full text-xs font-semibold transition disabled:opacity-50 ${on ? (r === 'going' ? 'bg-forest text-white' : 'bg-danger text-white') : 'bg-sand hover:bg-ink/10'}`}>
                            {(on ? '✓ ' : '') + (r === 'going' ? t('Going') : t("Can't go"))}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <AgendaBox code={m.code} items={Array.isArray(m.agenda) ? m.agenda : []}
                    onChanged={(agenda) => {
                      if (item.kind === 'host') setMeetings((list) => list.map((x) => (x.code === m.code ? { ...x, agenda } : x)));
                      else setInvited((list) => list.map((x) => (x.code === m.code ? { ...x, agenda } : x)));
                    }} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="text-left max-w-md mx-auto lg:max-w-none" aria-labelledby="h-recent">
        <h2 id="h-recent" className="text-center lg:text-left text-sm font-bold uppercase tracking-widest text-ink/40 mb-4">{t('Recent meetings')}</h2>
        {recent.length === 0 ? (
          <p className="text-center lg:text-left text-sm text-ink/50">{t('Nothing here yet. Your meetings will appear after you start one.')}</p>
        ) : (
          <ul className="space-y-2">
            {recent.map((m) => (
              <li key={m.id} className="bg-white border border-ink/10 rounded-2xl p-3 pl-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold truncate inline-flex items-center gap-2 max-w-full">
                    <span className="truncate">{m.title}</span>
                    <StatusBadge status={m.status} />
                  </p>
                  <p className="text-xs text-ink/50 font-mono tracking-widest">{m.code}</p>
                </div>
                {m.status !== 'cancelled' && (
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => router.push(`/meeting/summary?code=${m.code}`)} aria-label={t('Summary')} title={t('Summary: attendance, polls, Q&A')} className={roundBtn}>
                      <Icon name="summary" className="w-4 h-4" />
                    </button>
                    <button onClick={() => copyLink(m.code)} aria-label={t('Copy invite link')} className={roundBtn}>
                      <Icon name={copied === m.code ? 'check' : 'copy'} className="w-4 h-4" />
                    </button>
                    <button onClick={() => router.push(`/meeting/lobby?code=${m.code}`)} className="btn-primary !py-2 !px-5 text-sm">
                      {m.status === 'ended' ? t('Reopen') : t('Join')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
      </div>
    </AppShell>
  );
}
