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
import { useT } from '@/lib/i18n';
import { Panel, PanelHeader, Stat } from '@/components/Panel';
import type { T } from '@/lib/i18n';

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const mins = (a: string, b: string) => Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
const fmtMins = (m: number, t: T) => (m < 60 ? t('{n} min', { n: m }) : t('{h} h {m} min', { h: Math.floor(m / 60), m: m % 60 }));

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
    <section className="rounded-3xl border border-ink/10 p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold inline-flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-sand grid place-items-center"><Icon name={icon} className="w-4 h-4" /></span> {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function SummaryInner() {
  const t = useT();
  const code = (useSearchParams().get('code') ?? '').toUpperCase();
  const { user, loading } = useAuth(true);
  const [s, setS] = useState<MeetingSummary | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pickedDay, setPickedDay] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!user || !code) return;
    api.meetingSummary(code, pickedDay).then(setS).catch((e) => setError(e.message ?? t('Could not load the summary')));
  }, [user, code, pickedDay]);
  useEffect(() => {
    if (!user || !code) return;
    api.getNote(code).then((n) => setNotes(n.content)).catch(() => {});
  }, [user, code]);

  if (loading) return <AppShell><p className="text-ink/50">{t('Loading...')}</p></AppShell>;
  if (error) {
    return (
      <AppShell name={user?.displayName}>
        <Panel className="max-w-lg mx-auto">
          <PanelHeader icon="summary" title={error} subtitle={t('Only the host of a meeting can see its summary.')} />
          <div className="p-6"><Link href="/dashboard" className="btn-primary">{t('Back to dashboard')}</Link></div>
        </Panel>
      </AppShell>
    );
  }
  if (!s) return <AppShell name={user?.displayName}><p className="text-ink/50">{t('Loading the summary...')}</p></AppShell>;

  const list = people(s);
  const start = s.attendance.length ? s.attendance[0].joinedAt : (s.scheduledStart ?? s.createdAt);
  const end = s.attendance.length ? s.attendance.map((a) => a.leftAt).sort().slice(-1)[0] : start;
  const duration = mins(start, end);
  const day = new Date(start).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  function downloadCsv() {
    const rows = [[t('Name'), t('Role'), t('First joined'), t('Last left'), t('Minutes'), t('Times joined')]]
      .concat(list.map((p) => [p.name, p.host ? t('Host') : t('Participant'), new Date(p.first).toLocaleString(), new Date(p.last).toLocaleString(), String(p.minutes), String(p.times)]));
    downloadText(`${s!.title} ${s!.code} ${t('attendance')}.csv`, rows.map((r) => r.map(csvCell).join(',')).join('\n'));
  }

  function downloadAll() {
    const L: string[] = [];
    L.push(`${s!.title} (${s!.code})`, `${day}, ${time(start)} - ${time(end)} (${fmtMins(duration, t)})`, '');
    L.push(`${t('Attendance').toUpperCase()} (${list.length})`);
    list.forEach((p) => L.push(`- ${p.name}${p.host ? ` (${t('Host')})` : ''}: ${time(p.first)} - ${time(p.last)}, ${fmtMins(p.minutes, t)}`));
    if (s!.agenda.length) {
      L.push('', t('Agenda').toUpperCase());
      s!.agenda.forEach((a) => L.push(`[${a.done ? 'x' : ' '}] ${a.text}`));
    }
    if (s!.polls.length) {
      L.push('', t('Polls').toUpperCase());
      s!.polls.forEach((p) => {
        const total = p.counts.reduce((a, b) => a + b, 0);
        L.push(p.question);
        p.options.forEach((o, i) => L.push(`  ${o}: ${p.counts[i]}${total ? ` (${Math.round((p.counts[i] / total) * 100)}%)` : ''}`));
      });
    }
    if (s!.questions.length) {
      L.push('', t('Q&A').toUpperCase());
      s!.questions.slice().sort((a, b) => b.votes - a.votes).forEach((q) => L.push(`- ${q.text} (${q.author ?? t('Anonymous')}, ${t('{n} votes', { n: q.votes })}${q.answered ? `, ${t('Answered')}` : ''})`));
    }
    if (notes.trim()) L.push('', t('My notes').toUpperCase(), notes);
    downloadText(`${s!.title} ${s!.code} ${t('summary')}.txt`, L.join('\n'));
  }

  return (
    <AppShell name={user?.displayName}>
      <Panel>
      <PanelHeader icon="summary" eyebrow={t('Meeting summary')} title={s.title}
        subtitle={<>{day} · <span className="font-mono tracking-widest">{s.code}</span></>}
        actions={<>
          <Link href={`/meeting/lobby?code=${s.code}`} className="btn-secondary !py-2.5 text-sm">{t('Open meeting')}</Link>
          <button onClick={downloadAll} className="btn-accent !py-2.5 text-sm"><Icon name="download" className="w-4 h-4" /> {t('Download summary')}</button>
        </>} />
      <div className="p-5 sm:p-8 space-y-6">
        <div className="grid gap-2.5 grid-cols-2 lg:grid-cols-4">
          <Stat icon="clock" label={t('Length')} value={s.attendance.length ? fmtMins(duration, t) : '-'} />
          <Stat icon="users" label={t('People')} value={list.length} />
          <Stat icon="poll" label={t('Polls')} value={s.polls.length} />
          <Stat icon="qa" label={t('Questions')} value={s.questions.length} />
        </div>
        {s.attendance.length > 0 && (
          <p className="text-sm text-ink/55 -mt-2">{time(start)} - {time(end)}</p>
        )}
        {s.days.length > 1 && (
          <label className="flex items-center gap-2 text-sm">
            <span className="font-semibold">{s.personal ? t('Day') : t('Meeting on')}</span>
            <select className="input !w-auto !py-2" value={s.day ?? ''} onChange={(e) => setPickedDay(e.target.value)}>
              {s.days.map((d) => (
                <option key={d} value={d}>{new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</option>
              ))}
            </select>
          </label>
        )}
      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <Section icon="users" title={`${t('Attendance')} (${list.length})`}
          aside={list.length > 0 && (
            <button onClick={downloadCsv} className="h-9 px-3 rounded-full bg-sand hover:bg-ink/10 text-xs font-semibold inline-flex items-center gap-1.5">
              <Icon name="download" className="w-3.5 h-3.5" /> {t('Spreadsheet')}
            </button>
          )}>
          {list.length === 0 ? (
            <p className="text-sm text-ink/55">{t('No one has joined yet. Attendance is recorded while you, the host, are in the meeting.')}</p>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink/50">
                    <th className="font-semibold px-1 pb-2">{t('Name')}</th>
                    <th className="font-semibold px-1 pb-2">{t('Joined')}</th>
                    <th className="font-semibold px-1 pb-2">{t('Left')}</th>
                    <th className="font-semibold px-1 pb-2 text-right">{t('Time')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.name + p.first} className="border-t border-ink/5">
                      <td className="px-1 py-2 font-semibold">
                        {p.name}
                        {p.host && <span className="ml-1.5 text-[10px] font-bold bg-brand text-ink px-1.5 py-0.5 rounded-full">{t('Host')}</span>}
                        {p.times > 1 && <span className="block text-[11px] font-normal text-ink/45">{t('joined {n} times', { n: p.times })}</span>}
                      </td>
                      <td className="px-1 py-2 tabular-nums">{time(p.first)}</td>
                      <td className="px-1 py-2 tabular-nums">{time(p.last)}</td>
                      <td className="px-1 py-2 tabular-nums text-right">{fmtMins(p.minutes, t)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {s.invites.length > 0 && (
            <p className="text-xs text-ink/50">
              {t('{n} invited', { n: s.invites.length })} · {t('{n} said going', { n: s.invites.filter((i) => i.response === 'going').length })} · {t("{n} said they can't", { n: s.invites.filter((i) => i.response === 'declined').length })}
            </p>
          )}
        </Section>

        <div className="space-y-5">
          {s.agenda.length > 0 && !(s.recurrence && s.days.length > 1 && s.day !== s.days[0]) && (
            <Section icon="agenda" title={t('Agenda')} aside={<span className="text-xs text-ink/50">{t('{done} of {total} points done', { done: s.agenda.filter((a) => a.done).length, total: s.agenda.length })}</span>}>
              <AgendaList items={s.agenda} canEdit={false} />
            </Section>
          )}

          {s.polls.length > 0 && (
            <Section icon="poll" title={`${t('Polls')} (${s.polls.length})`}>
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
                      <p className="text-[11px] text-ink/45">{t('{n} answers', { n: total })}</p>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {s.questions.length > 0 && (
            <Section icon="qa" title={`${t('Q&A')} (${s.questions.length})`}>
              <ul className="space-y-2">
                {s.questions.slice().sort((a, b) => b.votes - a.votes).map((q, i) => (
                  <li key={i} className="bg-sand/50 rounded-2xl p-3 text-sm">
                    <p className="break-words">{q.text}</p>
                    <p className="text-xs text-ink/50 mt-1">
                      {q.author ?? t('Anonymous')} · {t('{n} votes', { n: q.votes })}{q.answered && <span className="text-forest font-semibold"> · {t('Answered')}</span>}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section icon="note" title={t('My notes')} aside={<Link href="/notes" className="text-xs font-semibold underline">{t('All notes')}</Link>}>
            {notes.trim()
              ? <p className="text-sm whitespace-pre-wrap break-words">{notes}</p>
              : <p className="text-sm text-ink/55">{t('You did not write notes in this meeting.')}</p>}
          </Section>
        </div>
      </div>
      </div>
      </Panel>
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
