'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { NoteItem } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icons';
import { downloadText } from '@/components/NotesPanel';
import { Panel, PanelHeader } from '@/components/Panel';
import { useT } from '@/lib/i18n';

function dateText(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/* The open note: edit it (saved automatically), download it, or open its meeting. */
function Editor({ note, onSaved, onBack }: { note: NoteItem; onSaved: (content: string) => void; onBack: () => void }) {
  const t = useT();
  const router = useRouter();
  const [text, setText] = useState(note.content);
  const [status, setStatus] = useState('');
  const timer = useRef<any>(null);

  function change(value: string) {
    setText(value);
    setStatus(t('Saving...'));
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try { await api.saveNote(note.code, value); setStatus(t('Saved')); onSaved(value); }
      catch { setStatus(t('Not saved. Check your connection.')); }
    }, 800);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="flex flex-col h-full min-h-[28rem]">
      <div className="flex flex-wrap items-center gap-2 px-5 sm:px-6 py-4 border-b border-ink/5">
        <button onClick={onBack} aria-label={t('Back')} className="md:hidden w-9 h-9 rounded-full hover:bg-sand grid place-items-center -ml-2">
          <Icon name="back" className="w-4 h-4" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-bold truncate">{note.title}</p>
          <p className="text-xs text-ink/50">{dateText(note.meetingDate)} · <span className="font-mono tracking-widest">{note.code}</span></p>
        </div>
        <span className="text-xs text-ink/50" role="status">{status}</span>
        <button onClick={() => downloadText(`${note.title} ${note.code} notes.txt`, text)} title={t('Download')}
          className="h-9 px-3.5 rounded-full bg-sand hover:bg-ink/10 text-sm font-semibold inline-flex items-center gap-1.5">
          <Icon name="download" className="w-4 h-4" /> <span className="hidden sm:inline">{t('Download')}</span>
        </button>
        <button onClick={() => router.push(`/meeting/lobby?code=${note.code}`)}
          className="h-9 px-3.5 rounded-full bg-ink text-white text-sm font-semibold">{t('Open meeting')}</button>
      </div>
      <textarea value={text} onChange={(e) => change(e.target.value)} aria-label={t('My notes')}
        className="flex-1 w-full px-5 sm:px-6 py-5 text-[15px] leading-relaxed resize-none focus:outline-none bg-transparent min-h-[22rem]" />
    </div>
  );
}

export default function NotesPage() {
  const t = useT();
  const { user, loading } = useAuth(true);
  const [notes, setNotes] = useState<NoteItem[] | null>(null);
  const [query, setQuery] = useState('');
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (user) api.myNotes().then((n) => { setNotes(n); if (n.length) setOpenCode(n[0].code); }).catch(() => setNotes([]));
  }, [user]);

  if (loading) return <AppShell><p className="text-ink/50">{t('Loading...')}</p></AppShell>;

  const q = query.trim().toLowerCase();
  const shown = (notes ?? []).filter((n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q));
  const current = (notes ?? []).find((n) => n.code === openCode) ?? null;

  return (
    <AppShell name={user?.displayName}>
      <Panel>
        <PanelHeader icon="note" title={t('My notes')} subtitle={t('Everything you wrote during your meetings. Only you can see these.')}
          actions={notes && notes.length > 0 ? (
            <input className="input !py-2 !rounded-full text-sm sm:w-64" placeholder={t('Search your notes')} aria-label={t('Search your notes')}
              value={query} onChange={(e) => setQuery(e.target.value)} />
          ) : undefined} />

        {notes === null ? (
          <p className="text-ink/50 p-8">{t('Loading your notes...')}</p>
        ) : notes.length === 0 ? (
          <div className="p-10 text-center">
            <span className="w-14 h-14 rounded-2xl bg-brand/15 text-brand-dark grid place-items-center mx-auto"><Icon name="note" className="w-6 h-6" /></span>
            <p className="font-semibold mt-4">{t('No notes yet')}</p>
            <p className="text-sm text-ink/60 mt-1 max-w-sm mx-auto">{t('In a meeting, tap Notes at the top to write things you want to remember. They will appear here.')}</p>
          </div>
        ) : (
          <div className="md:grid md:grid-cols-[19rem_minmax(0,1fr)]">
            {/* List of notes */}
            <div className={`md:border-r border-ink/5 md:block ${mobileOpen ? 'hidden' : ''}`}>
              {shown.length === 0 ? (
                <p className="text-sm text-ink/50 p-6">{t('No notes match "{q}".', { q: query })}</p>
              ) : (
                <ul className="p-3 space-y-1 md:max-h-[34rem] md:overflow-y-auto">
                  {shown.map((n) => {
                    const on = n.code === openCode;
                    return (
                      <li key={n.code}>
                        <button onClick={() => { setOpenCode(n.code); setMobileOpen(true); }} aria-current={on ? 'true' : undefined}
                          className={`w-full text-left rounded-2xl px-3.5 py-3 transition ${on ? 'bg-sand' : 'hover:bg-sand/50'}`}>
                          <p className={`truncate ${on ? 'font-bold' : 'font-semibold'}`}>{n.title}</p>
                          <p className="text-[11px] text-ink/45 mt-0.5">{dateText(n.meetingDate)}</p>
                          <p className="text-[13px] text-ink/60 mt-1 line-clamp-2 whitespace-pre-line">{n.content}</p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {/* The open note */}
            <div className={`${mobileOpen ? '' : 'hidden'} md:block min-w-0`}>
              {current ? (
                <Editor key={current.code} note={current} onBack={() => setMobileOpen(false)}
                  onSaved={(content) => setNotes((list) => (list ?? []).map((x) => (x.code === current.code ? { ...x, content } : x)))} />
              ) : (
                <p className="text-sm text-ink/50 p-8">{t('Pick a note on the left.')}</p>
              )}
            </div>
          </div>
        )}
      </Panel>
    </AppShell>
  );
}
