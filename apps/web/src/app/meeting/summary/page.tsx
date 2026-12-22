'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import type { MeetingSummary } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icons';
import { AgendaList } from '@/components/AgendaPanel';
import { downloadText } from '@/components/NotesPanel';

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const mins = (a: string, b: string) => Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
const fmtMins = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

/** One line per person: first join, last leave, total minutes (rejoins added up). */
function people(s: MeetingSummary) {
  const byName = new Map<string, { name: string; host: boolean; first: string; last: string; minutes: number; times: number }>();
  for (const a of s.attendance) {
    const key = a.name.trim().toLowerCase() + (a.isHost ? ':h' : '');
    const cur = byName.get(key);
    const m = mins(a.joinedAt, a.leftAt);
    if (!cur) byName.set(key, { name: a.name, host: a.isHost, first: a.joinedAt, last: a.leftAt, minutes: m, times: 1 });
    else {
      cur.minutes += m;
      cur.times += 1;
      if (a.joinedAt < cur.first) cur.first = a.joinedAt;
      if (a.leftAt > cur.last) cur.last = a.leftAt;
    }
  }
  return Array.from(byName.values()).sort((a, b) => (a.host === b.host ? a.first.localeCompare(b.first) : a.host ? -1 : 1));
}

function csvCell(v: string | number) {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

function Section({ icon, title, children, aside }: { icon: string; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="card text-left space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-lg inline-flex items-center gap-2"><Icon name={icon} className="w-4 h-4" /> {title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function SummaryInner() {
  const code = (useSearchParams().get('code') ?? '').toUpperCase();
  const { user, loading } = useAuth(true);
  const [s, setS] = useState<MeetingSummary | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pickedDay, setPickedDay] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!user || !code) return;
    api.meetingSummary(code, pickedDay).then(setS).catch((e) => setError(e.message ?? 'Could not load the summary'));
  }, [user, code, pickedDay]);
  useEffect(() => {
    if (!user || !code) return;
    api.getNote(code).then((n) => setNotes(n.content)).catch(() => {});
  }, [user, code]);

  if (loading) return <AppShell><p className="text-ink/50">Loading...</p></AppShell>;
  if (error) {
    return (
      <AppShell name={user?.displayName}>
        <div className="card max-w-md mx-auto">
          <p className="font-semibold">{error}</p>
          <p className="text-sm text-ink/60 mt-1">Only the host of a meeting can see its summary.</p>
          <Link href="/dashboard" className="btn-primary mt-4">Back to dashboard</Link>
        </div>
      </AppShell>
    );
  }
  if (!s) return <AppShell name={user?.displayName}><p className="text-ink/50">Loading the summary...</p></AppShell>;

  const list = people(s);
  const start = s.attendance.length ? s.attendance[0].joinedAt : (s.scheduledStart ?? s.createdAt);
  const end = s.attendance.length ? s.attendance.map((a) => a.leftAt).sort().slice(-1)[0] : start;
  const duration = mins(start, end);
  const day = new Date(start).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  function downloadCsv() {
    const rows = [['Name', 'Role', 'First joined', 'Last left', 'Minutes', 'Times joined']]
      .concat(list.map((p) => [p.name, p.host ? 'Host' : 'Participant', new Date(p.first).toLocaleString(), new Date(p.last).toLocaleString(), String(p.minutes), String(p.times)]));
    downloadText(`${s!.title} ${s!.code} attendance.csv`, rows.map((r) => r.map(csvCell).join(',')).join('\n'));
  }

  function downloadAll() {
    const L: string[] = [];
    L.push(`${s!.title} (${s!.code})`, `${day}, ${time(start)} to ${time(end)} (${fmtMins(duration)})`, '');
    L.push(`ATTENDANCE (${list.length})`);
    list.forEach((p) => L.push(`- ${p.name}${p.host ? ' (host)' : ''}: ${time(p.first)} to ${time(p.last)}, ${fmtMins(p.minutes)}`));
    if (s!.agenda.length) {
      L.push('', 'AGENDA');
      s!.agenda.forEach((a) => L.push(`[${a.done ? 'x' : ' '}] ${a.text}`));
    }
    if (s!.polls.length) {
      L.push('', 'POLLS');
      s!.polls.forEach((p) => {
        const total = p.counts.reduce((a, b) => a + b, 0);
        L.push(p.question);
        p.options.forEach((o, i) => L.push(`  ${o}: ${p.counts[i]}${total ? ` (${Math.round((p.counts[i] / total) * 100)}%)` : ''}`));
      });
    }
    if (s!.questions.length) {
      L.push('', 'Q&A');
      s!.questions.slice().sort((a, b) => b.votes - a.votes).forEach((q) => L.push(`- ${q.text} (${q.author ?? 'Anonymous'}, ${q.votes} votes${q.answered ? ', answered' : ''})`));
    }
    if (notes.trim()) L.push('', 'MY NOTES', notes);
    downloadText(`${s!.title} ${s!.code} summary.txt`, L.join('\n'));
  }

  return (
    <AppShell name={user?.displayName}>
      <div className="text-left max-w-xl mx-auto lg:max-w-none">
        <p className="text-sm font-bold uppercase tracking-widest text-ink/40">Meeting summary</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">{s.title}</h1>
        <p className="text-ink/60 mt-2">
          {day} · {s.attendance.length ? `${time(start)} to ${time(end)} · ${fmtMins(duration)}` : 'Nobody joined yet'} · {list.length} {list.length === 1 ? 'person' : 'people'}
        </p>
        {s.days.length > 1 && (
          <label className="mt-4 flex items-center gap-2 text-sm">
            <span className="font-semibold">{s.personal ? 'Day' : 'Meeting on'}</span>
            <select className="input !w-auto !py-2" value={s.day ?? ''} onChange={(e) => setPickedDay(e.target.value)}>
              {s.days.map((d) => (
                <option key={d} value={d}>{new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</option>
              ))}
            </select>
          </label>
        )}
        <div className="flex flex-wrap gap-2 mt-4">
          <button onClick={downloadAll} className="btn-accent !py-2.5 text-sm"><Icon name="download" className="w-4 h-4" /> Download summary</button>
          <Link href={`/meeting/lobby?code=${s.code}`} className="btn-secondary !py-2.5 text-sm">Open meeting</Link>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2 items-start mt-8 max-w-xl mx-auto lg:max-w-none">
        <Section icon="users" title={`Attendance (${list.length})`}
          aside={list.length > 0 && (
            <button onClick={downloadCsv} className="h-9 px-3 rounded-full bg-sand hover:bg-ink/10 text-xs font-semibold inline-flex items-center gap-1.5">
              <Icon name="download" className="w-3.5 h-3.5" /> Spreadsheet
            </button>
          )}>
          {list.length === 0 ? (
            <p className="text-sm text-ink/55">No one has joined yet. Attendance is recorded while you, the host, are in the meeting.</p>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink/50">
                    <th className="font-semibold px-1 pb-2">Name</th>
                    <th className="font-semibold px-1 pb-2">Joined</th>
                    <th className="font-semibold px-1 pb-2">Left</th>
                    <th className="font-semibold px-1 pb-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.name + p.first} className="border-t border-ink/5">
                      <td className="px-1 py-2 font-semibold">
                        {p.name}
                        {p.host && <span className="ml-1.5 text-[10px] font-bold bg-brand text-ink px-1.5 py-0.5 rounded-full">Host</span>}
                        {p.times > 1 && <span className="block text-[11px] font-normal text-ink/45">joined {p.times} times</span>}
                      </td>
                      <td className="px-1 py-2 tabular-nums">{time(p.first)}</td>
                      <td className="px-1 py-2 tabular-nums">{time(p.last)}</td>
                      <td className="px-1 py-2 tabular-nums text-right">{fmtMins(p.minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {s.invites.length > 0 && (
            <p className="text-xs text-ink/50">
              {s.invites.length} invited · {s.invites.filter((i) => i.response === 'going').length} said going · {s.invites.filter((i) => i.response === 'declined').length} said they can&rsquo;t
            </p>
          )}
        </Section>

        <div className="space-y-5">
          {s.agenda.length > 0 && !(s.recurrence && s.days.length > 1 && s.day !== s.days[0]) && (
            <Section icon="agenda" title="Agenda" aside={<span className="text-xs text-ink/50">{s.agenda.filter((a) => a.done).length} of {s.agenda.length} done</span>}>
              <AgendaList items={s.agenda} canEdit={false} />
            </Section>
          )}

          {s.polls.length > 0 && (
            <Section icon="poll" title={`Polls (${s.polls.length})`}>
              <div className="space-y-5">
                {s.polls.map((p) => {
                  const total = p.counts.reduce((a, b) => a + b, 0);
                  return (
                    <div key={p.id} className="space-y-2">
                      <p className="font-semibold text-sm">{p.question}</p>
                      {p.options.map((o, i) => {
                        const pct = total ? Math.round((p.counts[i] / total) * 100) : 0;
                        return (
                          <div key={i}>
                            <div className="flex justify-between text-xs font-semibold"><span>{o}</span><span className="tabular-nums">{p.counts[i]} · {pct}%</span></div>
                            <div className="h-2 bg-sand rounded-full overflow-hidden mt-1"><div className="h-full bg-brand rounded-full" style={{ width: `${pct}%` }} /></div>
                          </div>
                        );
                      })}
                      <p className="text-[11px] text-ink/45">{total} {total === 1 ? 'answer' : 'answers'}</p>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {s.questions.length > 0 && (
            <Section icon="qa" title={`Q&A (${s.questions.length})`}>
              <ul className="space-y-2">
                {s.questions.slice().sort((a, b) => b.votes - a.votes).map((q, i) => (
                  <li key={i} className="bg-sand/50 rounded-2xl p-3 text-sm">
                    <p className="break-words">{q.text}</p>
                    <p className="text-xs text-ink/50 mt-1">
                      {q.author ?? 'Anonymous'} · {q.votes} {q.votes === 1 ? 'vote' : 'votes'}{q.answered && <span className="text-forest font-semibold"> · Answered</span>}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section icon="note" title="My notes" aside={<Link href="/notes" className="text-xs font-semibold underline">All notes</Link>}>
            {notes.trim()
              ? <p className="text-sm whitespace-pre-wrap break-words">{notes}</p>
              : <p className="text-sm text-ink/55">You did not write notes in this meeting.</p>}
          </Section>
        </div>
      </div>
    </AppShell>
  );
}

export default function SummaryPage() {
  return (
    <Suspense fallback={null}>
      <SummaryInner />
    </Suspense>
  );
}
