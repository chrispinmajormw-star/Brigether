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

/* A small calendar block: day number over the month, e.g. 22 / DEC. */
function DateBlock({ date, hot }: { date: Date; hot?: boolean }) {
  return (
    <span className={`w-12 h-12 rounded-2xl grid place-items-center content-center shrink-0 leading-none ${hot ? 'bg-brand text-ink' : 'bg-sand text-ink'}`}>
      <span className="text-lg font-extrabold tabular-nums">{date.getDate()}</span>
      <span className={`text-[10px] font-bold uppercase tracking-wider mt-0.5 ${hot ? 'text-ink/70' : 'text-ink/50'}`}>
        {date.toLocaleString(undefined, { month: 'short' })}
      </span>
    </span>
  );
}

const meetingDate = (m: any) => new Date(m.scheduledStart ?? m.createdAt ?? Date.now());
const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/* Today, Yesterday, This week, or the month name. */
function dayGroup(d: Date, t: T) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - day.getTime()) / 86400000);
  if (diff <= 0) return t('Today');
  if (diff === 1) return t('Yesterday');
  if (diff < 7) return t('This week');
  return d.toLocaleString(undefined, { month: 'long', year: 'numeric' });
}

function StatusBadge({ status }: { status: string }) {
  const t = useT();
  if (status === 'live') return <span className="text-[11px] font-bold bg-forest/10 text-forest rounded-full px-2 py-0.5">{t('Live')}</span>;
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
  const [view, setView] = useState<'upcoming' | 'recent' | null>(null);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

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
  const recentAll = meetings.filter((m) => !m.personal && !hosted.includes(m));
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

  const q = query.trim().toLowerCase();
  const found = q ? recentAll.filter((m) => `${m.title} ${m.code}`.toLowerCase().includes(q)) : recentAll;
  const recent = showAll || q ? found : found.slice(0, 8);
  const tab = view ?? (upcoming.length > 0 ? 'upcoming' : 'recent');
  const firstName = (user?.displayName ?? '').trim().split(/\s+/)[0];
  const initial = (user?.displayName ?? '?').trim().charAt(0).toUpperCase();

  // Recent meetings, grouped under Today / Yesterday / This week / month.
  const groups: { label: string; items: any[] }[] = [];
  for (const m of recent) {
    const label = dayGroup(meetingDate(m), t);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(m); else groups.push({ label, items: [m] });
  }

  const iconBtn = 'w-9 h-9 rounded-full grid place-items-center text-ink/60 hover:bg-sand hover:text-ink transition';
  const pill = 'h-9 px-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition';

  return (
    <AppShell name={user?.displayName}>
      <div className="text-left bg-white rounded-[2rem] shadow-xl shadow-ink/5 ring-1 ring-ink/5 overflow-clip">
        {/* Greeting */}
        <div className="flex items-center gap-3.5 px-5 sm:px-8 py-5 border-b border-ink/5">
          <span className="w-12 h-12 rounded-full bg-brand text-ink text-lg font-extrabold grid place-items-center shrink-0">{initial}</span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">{greeting(t)}, {firstName}</h1>
            <p className="text-sm text-ink/55">{t('Who are you meeting today?')}</p>
          </div>
          <button onClick={() => router.push('/create')} className="hidden sm:inline-flex btn-primary !py-2.5 !px-5 text-sm shrink-0">
            <Icon name="clock" className="w-4 h-4" /> {t('Schedule')}
          </button>
        </div>

        <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)]">
          {/* Left: start or join, personal room, schedule */}
          <aside className="p-5 sm:p-6 lg:p-7 space-y-5 lg:border-r border-ink/5 bg-cream/60">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45 mb-2">{t('Quick start')}</p>
              <div className="[&>div]:max-w-none [&>div]:shadow-none [&>div]:rounded-3xl">
                <Door busy={busy} onStart={startMeeting} />
              </div>
            </div>

            {room !== undefined && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45 mb-2">{t('Your personal room')}</p>
                {room ? (
                  <div className="bg-ink text-white rounded-3xl p-4">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-2xl bg-white/10 grid place-items-center shrink-0"><Icon name="door" className="w-4 h-4" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="font-mono tracking-widest font-bold truncate">{room}</p>
                        <p className="text-xs text-white/50 truncate">{roomLink(room).replace(/^https?:\/\//, '')}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-[1fr_auto_auto] gap-2 mt-3">
                      <button onClick={() => router.push(`/meeting/lobby?code=${room}`)} className="h-10 rounded-full bg-brand text-ink text-sm font-bold">{t('Open room')}</button>
                      <button onClick={() => copyRoom(room)} aria-label={t('Copy your room link')} title={t('Copy your room link')}
                        className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center">
                        <Icon name={copied === 'room' ? 'check' : 'copy'} className="w-4 h-4" />
                      </button>
                      <button onClick={() => router.push(`/meeting/summary?code=${room}`)} aria-label={t('Summary')} title={t('Summary')}
                        className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center">
                        <Icon name="summary" className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => router.push('/settings#room')} className="w-full text-left bg-white border border-dashed border-ink/20 rounded-3xl p-4 hover:border-ink/40 flex items-center gap-3">
                    <span className="w-10 h-10 rounded-2xl bg-sand grid place-items-center shrink-0"><Icon name="door" className="w-4 h-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-sm">{t('Get your personal room')}</span>
                      <span className="block text-xs text-ink/55 mt-0.5">{t('One permanent link that always opens your meeting. Set it up in Settings.')}</span>
                    </span>
                    <Icon name="chevronRight" className="w-4 h-4 text-ink/40 shrink-0" />
                  </button>
                )}
              </div>
            )}

            <button onClick={() => router.push('/create')}
              className="sm:hidden w-full text-left bg-white border border-ink/10 rounded-3xl p-4 hover:border-ink/30 flex items-center gap-3">
              <span className="w-10 h-10 rounded-2xl bg-brand/15 text-brand-dark grid place-items-center shrink-0"><Icon name="clock" className="w-4 h-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-sm">{t('Schedule a meeting')}</span>
                <span className="block text-xs text-ink/55 mt-0.5">{t('Pick a time and invite people by email.')}</span>
              </span>
              <Icon name="chevronRight" className="w-4 h-4 text-ink/40 shrink-0" />
            </button>
          </aside>

          {/* Right: meetings */}
          <section aria-label={t('Your meetings')} className="p-5 sm:p-6 lg:p-8 min-w-0">
            <div className="flex flex-wrap items-center gap-3 mb-5">
              <div role="tablist" aria-label={t('Your meetings')} className="bg-sand rounded-full p-1 flex gap-1">
                {([['upcoming', t('Upcoming'), upcoming.length], ['recent', t('Recent'), recentAll.length]] as const).map(([id, label, n]) => (
                  <button key={id} role="tab" aria-selected={tab === id} onClick={() => setView(id)}
                    className={`h-9 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2 transition ${tab === id ? 'bg-ink text-white' : 'text-ink/60 hover:text-ink'}`}>
                    {label}
                    {n > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] grid place-items-center ${tab === id ? 'bg-white/20' : 'bg-white'}`}>{n}</span>}
                  </button>
                ))}
              </div>
              {tab === 'recent' && recentAll.length > 5 && (
                <label className="relative flex-1 min-w-[12rem]">
                  <span className="sr-only">{t('Search meetings')}</span>
                  <input className="input !py-2 !h-11 !rounded-full text-sm" value={query} placeholder={t('Search by name or code')}
                    onChange={(e) => setQuery(e.target.value)} />
                </label>
              )}
            </div>

            {tab === 'upcoming' && (
              upcoming.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-ink/15 p-8 text-center">
                  <Icon name="clock" className="w-8 h-8 mx-auto text-ink/30" />
                  <p className="font-semibold mt-3">{t('No meetings planned')}</p>
                  <p className="text-sm text-ink/55 mt-1">{t('Schedule one and the people you invite get an email with a reminder.')}</p>
                  <button onClick={() => router.push('/create')} className="btn-primary !py-2.5 !px-5 text-sm mt-4">{t('Schedule a meeting')}</button>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {upcoming.map((item) => {
                    const m: any = item.m;
                    const w = m.scheduledStart ? whenText(m, t) : { main: t('Started without a set time'), hint: t('Happening now') };
                    const now2 = w.hint === t('Happening now');
                    const responses = item.kind === 'host'
                      ? {
                          invited: m.invites?.length ?? 0,
                          going: (m.invites ?? []).filter((i: any) => i.response === 'going').length,
                          declined: (m.invites ?? []).filter((i: any) => i.response === 'declined').length,
                        }
                      : m.counts;
                    return (
                      <li key={`${item.kind}-${m.id}`} className={`rounded-3xl border p-4 transition ${now2 ? 'border-brand/40 bg-brand/5' : 'border-ink/10 bg-white'}`}>
                        <div className="flex items-start gap-3.5">
                          <DateBlock date={meetingDate(m)} hot={now2} />
                          <div className="min-w-0 flex-1">
                            {item.kind === 'invited' && (
                              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-dark">{t('Invited by {name}', { name: m.hostName })}</p>
                            )}
                            <p className="font-semibold truncate">{m.title}</p>
                            <p className="text-sm text-ink/60 mt-0.5">
                              {m.scheduledStart ? clock(new Date(m.scheduledStart)) : w.main}
                              {' · '}<span className={now2 ? 'text-brand-dark font-semibold' : ''}>{w.hint}</span>
                              {m.recurrence && <> · {m.recurrence === 'weekly' ? t('every week') : m.recurrence === 'biweekly' ? t('every 2 weeks') : t('every month')}</>}
                            </p>
                            {responses.invited > 0 && (
                              <p className="text-xs text-ink/50 mt-0.5 inline-flex items-center gap-1.5">
                                <Icon name="users" className="w-3.5 h-3.5" />
                                {t('{going} going of {invited}', { going: responses.going, invited: responses.invited })}
                                {responses.declined > 0 ? ` · ${t("{n} can't come", { n: responses.declined })}` : ''}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button onClick={() => copyLink(m.code)} aria-label={t('Copy invite link')} title={t('Copy invite link')} className={iconBtn}>
                              <Icon name={copied === m.code ? 'check' : 'copy'} className="w-4 h-4" />
                            </button>
                            <button onClick={() => router.push(`/meeting/lobby?code=${m.code}`)}
                              className={`${pill} ${now2 ? 'bg-brand text-ink' : 'bg-ink text-white hover:bg-ink/85'}`}>
                              <Icon name="video" className="w-4 h-4" /> {item.kind === 'host' ? t('Start') : t('Join')}
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 pt-3 border-t border-ink/5 flex flex-wrap items-center gap-x-4 gap-y-2 sm:pl-[3.875rem]">
                          {item.kind === 'host' ? (
                            <button onClick={() => cancelMeeting(m)} disabled={cancelling === m.code}
                              className="text-xs font-semibold text-danger hover:underline disabled:opacity-50 order-last ml-auto">
                              {cancelling === m.code ? t('Cancelling...') : t('Cancel meeting')}
                            </button>
                          ) : (
                            <div className="flex items-center gap-2" role="group" aria-label={t('Will you attend?')}>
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
                          <div className="[&>div]:mt-0 w-full sm:w-auto">
                            <AgendaBox code={m.code} items={Array.isArray(m.agenda) ? m.agenda : []}
                              onChanged={(agenda) => {
                                if (item.kind === 'host') setMeetings((list) => list.map((x) => (x.code === m.code ? { ...x, agenda } : x)));
                                else setInvited((list) => list.map((x) => (x.code === m.code ? { ...x, agenda } : x)));
                              }} />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )
            )}

            {tab === 'recent' && (
              recentAll.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-ink/15 p-8 text-center">
                  <Icon name="video" className="w-8 h-8 mx-auto text-ink/30" />
                  <p className="font-semibold mt-3">{t('No meetings yet')}</p>
                  <p className="text-sm text-ink/55 mt-1">{t('Nothing here yet. Your meetings will appear after you start one.')}</p>
                </div>
              ) : groups.length === 0 ? (
                <p className="text-sm text-ink/55 py-6 text-center">{t('No meetings match "{q}".', { q: query.trim() })}</p>
              ) : (
                <div className="space-y-6">
                  {groups.map((g) => (
                    <div key={g.label}>
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45 mb-2">{g.label}</p>
                      <ul className="rounded-3xl border border-ink/10 divide-y divide-ink/5 overflow-hidden">
                        {g.items.map((m) => {
                          const d = meetingDate(m);
                          const off = m.status === 'cancelled';
                          return (
                            <li key={m.id} className={`flex items-center gap-3.5 px-4 py-3 hover:bg-cream/70 transition ${off ? 'opacity-60' : ''}`}>
                              <DateBlock date={d} />
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold truncate inline-flex items-center gap-2 max-w-full">
                                  <span className="truncate">{m.title}</span>
                                  <StatusBadge status={m.status} />
                                </p>
                                <p className="text-xs text-ink/50 mt-0.5">
                                  {clock(d)} · <span className="font-mono tracking-widest">{m.code}</span>
                                  {m.invites?.length > 0 && <> · {t('{n} invited', { n: m.invites.length })}</>}
                                </p>
                              </div>
                              {!off && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button onClick={() => copyLink(m.code)} aria-label={t('Copy invite link')} title={t('Copy invite link')} className={iconBtn}>
                                    <Icon name={copied === m.code ? 'check' : 'copy'} className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => router.push(`/meeting/summary?code=${m.code}`)} title={t('Summary: attendance, polls, Q&A')}
                                    className={`${pill} bg-sand hover:bg-ink/10`}>
                                    <Icon name="summary" className="w-4 h-4" /> <span className="hidden sm:inline">{t('Summary')}</span>
                                  </button>
                                  <button onClick={() => router.push(`/meeting/lobby?code=${m.code}`)} title={m.status === 'ended' ? t('Reopen') : t('Join')}
                                    className={`${pill} border border-ink/15 hover:bg-ink hover:text-white hover:border-ink`}>
                                    <Icon name="join" className="w-4 h-4" /> <span className="hidden sm:inline">{m.status === 'ended' ? t('Reopen') : t('Join')}</span>
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                  {!q && !showAll && found.length > recent.length && (
                    <button onClick={() => setShowAll(true)} className="w-full h-11 rounded-full border border-ink/10 hover:bg-sand text-sm font-semibold">
                      {t('Show all ({n})', { n: found.length })}
                    </button>
                  )}
                </div>
              )
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
