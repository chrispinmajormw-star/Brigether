'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Door } from '@/components/Door';
import { Icon } from '@/components/Icons';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const HOUR = 60 * 60 * 1000;
const startOf = (m: any) => new Date(m.scheduledStart).getTime();
const endOf = (m: any) => (m.scheduledEnd ? new Date(m.scheduledEnd).getTime() : startOf(m) + HOUR);

function whenText(m: any): { main: string; hint: string } {
  const start = new Date(m.scheduledStart);
  const main = start.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const mins = Math.round((start.getTime() - Date.now()) / 60000);
  let hint = '';
  if (mins <= 0) hint = 'Happening now';
  else if (mins < 60) hint = `Starts in ${mins} min`;
  else if (mins < 24 * 60) hint = `Starts in ${Math.round(mins / 60)} h`;
  else hint = `In ${Math.round(mins / (24 * 60))} days`;
  return { main, hint };
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'cancelled') return <span className="text-[11px] font-bold bg-danger/10 text-danger rounded-full px-2 py-0.5">Cancelled</span>;
  if (status === 'ended') return <span className="text-[11px] font-bold bg-ink/10 text-ink/60 rounded-full px-2 py-0.5">Ended</span>;
  return null;
}

export default function DashboardPage() {
  const { user, loading } = useAuth(true);
  const router = useRouter();
  const [meetings, setMeetings] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (user) api.myMeetings().then(setMeetings).catch(() => {});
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
    const msg = n > 0
      ? `Cancel "${m.title}"? The ${n} ${n === 1 ? 'person' : 'people'} you invited will get a cancellation email.`
      : `Cancel "${m.title}"?`;
    if (!window.confirm(msg)) return;
    setCancelling(m.code);
    try {
      await api.cancelMeeting(m.code);
      setMeetings((list) => list.map((x) => (x.code === m.code ? { ...x, status: 'cancelled' } : x)));
    } catch (err: any) {
      alert(err.message ?? 'Could not cancel the meeting');
    } finally {
      setCancelling(null);
    }
  }

  if (loading) return <AppShell><p className="text-ink/50">Loading...</p></AppShell>;

  const now = Date.now();
  const upcoming = meetings
    .filter((m) => m.status === 'scheduled' && m.scheduledStart && endOf(m) > now)
    .sort((a, b) => startOf(a) - startOf(b));
  const recent = meetings.filter((m) => !upcoming.includes(m)).slice(0, 10);

  const roundBtn = 'w-10 h-10 rounded-full bg-sand grid place-items-center hover:bg-ink hover:text-white transition';

  return (
    <AppShell name={user?.displayName}>
      <p className="text-ink/50 font-medium">{greeting()}</p>
      <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mt-1">{user?.displayName}</h1>
      <p className="text-ink/60 mt-3 mb-8">Who are you meeting today?</p>

      <Door busy={busy} onStart={startMeeting} />
      <button onClick={() => router.push('/create')} className="mt-5 text-sm font-semibold text-ink/60 underline hover:text-ink">
        Schedule a meeting or invite people by email
      </button>

      {upcoming.length > 0 && (
        <section className="mt-14 text-left max-w-md mx-auto" aria-labelledby="h-upcoming">
          <h2 id="h-upcoming" className="text-center text-sm font-bold uppercase tracking-widest text-ink/40 mb-4">Upcoming</h2>
          <ul className="space-y-2">
            {upcoming.map((m) => {
              const w = whenText(m);
              const invited = m.invites?.length ?? 0;
              return (
                <li key={m.id} className="bg-white border border-ink/10 rounded-2xl p-3 pl-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{m.title}</p>
                      <p className="text-sm">{w.main}</p>
                      <p className="text-xs text-ink/50 mt-0.5">
                        <span className={w.hint === 'Happening now' ? 'text-brand-dark font-semibold' : ''}>{w.hint}</span>
                        {invited > 0 && <> · {invited} invited</>}
                        <span className="font-mono tracking-widest"> · {m.code}</span>
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => copyLink(m.code)} aria-label="Copy invite link" title="Copy invite link" className={roundBtn}>
                        <Icon name={copied === m.code ? 'check' : 'copy'} className="w-4 h-4" />
                      </button>
                      <button onClick={() => router.push(`/meeting/lobby?code=${m.code}`)} className="btn-primary !py-2 !px-5 text-sm">Start</button>
                    </div>
                  </div>
                  <button onClick={() => cancelMeeting(m)} disabled={cancelling === m.code}
                    className="mt-2 text-xs font-semibold text-danger underline disabled:opacity-50">
                    {cancelling === m.code ? 'Cancelling...' : 'Cancel meeting'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-14 text-left max-w-md mx-auto" aria-labelledby="h-recent">
        <h2 id="h-recent" className="text-center text-sm font-bold uppercase tracking-widest text-ink/40 mb-4">Recent meetings</h2>
        {recent.length === 0 ? (
          <p className="text-center text-sm text-ink/50">Nothing here yet. Your meetings will appear after you start one.</p>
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
                    <button onClick={() => copyLink(m.code)} aria-label="Copy invite link" className={roundBtn}>
                      <Icon name={copied === m.code ? 'check' : 'copy'} className="w-4 h-4" />
                    </button>
                    <button onClick={() => router.push(`/meeting/lobby?code=${m.code}`)} className="btn-primary !py-2 !px-5 text-sm">
                      {m.status === 'ended' ? 'Reopen' : 'Join'}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
