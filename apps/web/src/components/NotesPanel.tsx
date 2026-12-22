'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { hasStoredSession } from '@/lib/session';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

type Mode = 'loading' | 'account' | 'device';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const localKey = (code: string) => `bg:note:${code}`;

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/[^\w\- .]+/g, '').trim() || 'notes.txt';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function stamp() {
  return new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/* Private notes during a meeting. Signed-in people's notes are saved to their account; guests' stay on this device. */
export function NotesPanel({ code, title, onClose }: { code: string; title?: string; onClose: () => void }) {
  const t = useT();
  const [mode, setMode] = useState<Mode>('loading');
  const [text, setText] = useState('');
  const [save, setSave] = useState<SaveState>('idle');
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<any>(null);
  const pending = useRef<string | null>(null);
  const modeRef = useRef<Mode>('loading');
  modeRef.current = mode;

  useEffect(() => {
    let cancelled = false;
    const useDevice = () => {
      let saved = '';
      try { saved = localStorage.getItem(localKey(code)) || ''; } catch {}
      if (!cancelled) { setText(saved); setMode('device'); }
    };
    if (!hasStoredSession()) { useDevice(); return; }
    api.getNote(code)
      .then((n) => { if (!cancelled) { setText(n.content); setMode('account'); } })
      .catch(useDevice);
    return () => { cancelled = true; };
  }, [code]);

  const flush = useCallback(async () => {
    const value = pending.current;
    if (value === null) return;
    pending.current = null;
    if (modeRef.current === 'device') {
      try { localStorage.setItem(localKey(code), value); setSave('saved'); } catch { setSave('error'); }
      return;
    }
    setSave('saving');
    try { await api.saveNote(code, value); setSave('saved'); }
    catch { setSave('error'); pending.current = value; }
  }, [code]);

  /* Save when the panel closes. */
  useEffect(() => () => { clearTimeout(timer.current); void flush(); }, [flush]);

  function change(value: string) {
    setText(value.slice(0, 20000));
    pending.current = value.slice(0, 20000);
    setSave('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  }

  function addTime() {
    const el = areaRef.current;
    const pos = el ? el.selectionStart : text.length;
    const before = text.slice(0, pos);
    const after = text.slice(pos);
    const ins = `${before && !before.endsWith('\n') ? '\n' : ''}[${stamp()}] `;
    change(before + ins + after);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const at = before.length + ins.length;
      el.setSelectionRange(at, at);
    });
  }

  const status = t(
    mode === 'loading' ? 'Loading...'
    : save === 'saving' ? 'Saving...'
    : save === 'error' ? 'Not saved. Check your connection.'
    : mode === 'device' ? 'Saved on this device'
    : save === 'saved' ? 'Saved to your account'
    : 'Private to you');

  return (
    <aside aria-label={t('My notes')}
      className="fixed z-40 bg-white text-ink shadow-2xl flex flex-col inset-x-0 bottom-0 top-16 rounded-t-3xl sm:inset-x-auto sm:right-4 sm:top-20 sm:bottom-28 sm:w-[22rem] sm:rounded-3xl">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <div className="min-w-0">
          <h2 className="font-bold inline-flex items-center gap-2"><Icon name="note" className="w-4 h-4" /> {t('My notes')}</h2>
          <p className={`text-xs ${save === 'error' ? 'text-danger' : 'text-ink/50'}`} role="status">{status}</p>
        </div>
        <button onClick={onClose} aria-label={t('Close')} className="w-9 h-9 rounded-full hover:bg-sand grid place-items-center shrink-0">
          <Icon name="x" className="w-4 h-4" />
        </button>
      </div>

      <textarea
        ref={areaRef}
        value={text}
        onChange={(e) => change(e.target.value)}
        disabled={mode === 'loading'}
        placeholder={t('Write anything you want to remember: decisions, action points, ideas...\n\nOnly you can see these notes.')}
        className="flex-1 mx-4 p-3 rounded-2xl bg-sand/60 border border-ink/10 resize-none text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-brand"
      />

      {mode === 'device' && (
        <p className="mx-4 mt-2 text-xs text-ink/55">
          {t('You are not signed in, so these notes stay in this browser. Create an account to keep notes from every meeting.')}
        </p>
      )}

      <div className="flex gap-2 p-4">
        <button onClick={addTime} disabled={mode === 'loading'}
          className="flex-1 h-10 rounded-full bg-sand hover:bg-ink/10 text-sm font-semibold inline-flex items-center justify-center gap-1.5">
          <Icon name="clock" className="w-4 h-4" /> {t('Add time')}
        </button>
        <button onClick={() => downloadText(`${title || 'Brigether meeting'} ${code} notes.txt`, text)} disabled={!text}
          className="flex-1 h-10 rounded-full bg-sand hover:bg-ink/10 text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40">
          <Icon name="download" className="w-4 h-4" /> {t('Download')}
        </button>
      </div>
    </aside>
  );
}
