'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { NoteItem } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icons';
import { downloadText } from '@/components/NotesPanel';
import { useT } from '@/lib/i18n';

function dateText(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function NoteCard({ note, onSaved }: { note: NoteItem; onSaved: (content: string) => void }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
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
    <li className="bg-white border border-ink/10 rounded-2xl p-4 text-left">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold truncate">{note.title}</p>
            <p className="text-xs text-ink/50">{dateText(note.meetingDate)} · <span className="font-mono tracking-widest">{note.code}</span></p>
          </div>
          <Icon name="chevronDown" className={`w-4 h-4 text-ink/40 shrink-0 mt-1 transition ${open ? 'rotate-180' : ''}`} />
        </div>
        {!open && <p className="text-sm text-ink/70 mt-2 line-clamp-2 whitespace-pre-line">{text}</p>}
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          <textarea value={text} onChange={(e) => change(e.target.value)} rows={10}
            className="w-full p-3 rounded-2xl bg-sand/60 border border-ink/10 text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-brand" />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-ink/50 flex-1" role="status">{status}</span>
            <button onClick={() => downloadText(`${note.title} ${note.code} notes.txt`, text)}
              className="h-9 px-4 rounded-full bg-sand hover:bg-ink/10 text-sm font-semibold inline-flex items-center gap-1.5">
              <Icon name="download" className="w-4 h-4" /> {t('Download')}
            </button>
            <button onClick={() => router.push(`/meeting/lobby?code=${note.code}`)}
              className="h-9 px-4 rounded-full bg-ink text-white text-sm font-semibold">{t('Open meeting')}</button>
          </div>
        </div>
      )}
    </li>
  );
}

export default function NotesPage() {
  const t = useT();
  const { user, loading } = useAuth(true);
  const [notes, setNotes] = useState<NoteItem[] | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (user) api.myNotes().then(setNotes).catch(() => setNotes([]));
  }, [user]);

  if (loading) return <AppShell><p className="text-ink/50">{t('Loading...')}</p></AppShell>;

  const q = query.trim().toLowerCase();
  const shown = (notes ?? []).filter((n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q));

  return (
    <AppShell name={user?.displayName}>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{t('My notes')}</h1>
      <p className="text-ink/60 mt-2 mb-8">{t('Everything you wrote during your meetings. Only you can see these.')}</p>

      {notes && notes.length > 0 && (
        <input className="input max-w-xl mx-auto mb-4" placeholder={t('Search your notes')} aria-label={t('Search your notes')}
          value={query} onChange={(e) => setQuery(e.target.value)} />
      )}

      {notes === null ? (
        <p className="text-ink/50">{t('Loading your notes...')}</p>
      ) : notes.length === 0 ? (
        <div className="card max-w-md mx-auto">
          <Icon name="note" className="w-8 h-8 mx-auto text-brand" />
          <p className="font-semibold mt-3">{t('No notes yet')}</p>
          <p className="text-sm text-ink/60 mt-1">{t('In a meeting, tap Notes at the top to write things you want to remember. They will appear here.')}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="text-sm text-ink/50">{t('No notes match "{q}".', { q: query })}</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2 items-start max-w-xl mx-auto lg:max-w-none">
          {shown.map((n) => (
            <NoteCard key={n.code} note={n}
              onSaved={(content) => setNotes((list) => (list ?? []).map((x) => (x.code === n.code ? { ...x, content } : x)))} />
          ))}
        </ul>
      )}
    </AppShell>
  );
}
