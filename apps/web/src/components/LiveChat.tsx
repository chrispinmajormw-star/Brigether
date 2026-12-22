'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { EmojiPicker } from './EmojiPicker';
import type { ChatMsg } from '@/lib/useCall';
import { useT } from '@/lib/i18n';

const SHOW_MS = 9000;
const MAX_SHOWN = 5;

function useBubbles(messages: ChatMsg[]) {
  const [shown, setShown] = useState<ChatMsg[]>([]);
  const seen = useRef<Set<string>>(new Set());
  const timers = useRef<any[]>([]);

  useEffect(() => {
    const fresh = messages.filter((m) => !seen.current.has(m.id));
    if (fresh.length === 0) return;
    fresh.forEach((m) => {
      seen.current.add(m.id);
      timers.current.push(
        setTimeout(() => setShown((s) => s.filter((x) => x.id !== m.id)), SHOW_MS),
      );
    });
    setShown((s) => s.concat(fresh).slice(-MAX_SHOWN));
  }, [messages]);

  useEffect(() => () => { timers.current.forEach((t) => clearTimeout(t)); }, []);
  return shown;
}

/* Messages that appear, then fade away by themselves. */
export function ChatBubbles({ messages, className = '' }: { messages: ChatMsg[]; className?: string }) {
  const t = useT();
  const shown = useBubbles(messages);
  return (
    <div role="log" aria-live="polite" className={className}>
      {shown.map((m) => (
        <div key={m.id} className="chat-bubble max-w-full break-words rounded-2xl bg-black/50 backdrop-blur-sm px-3 py-1.5 text-sm text-white shadow-lg">
          <span className={`font-bold mr-1.5 ${m.me ? 'text-brand' : 'text-white/70'}`}>{m.me ? t('You') : m.from}</span>
          {m.text}
        </div>
      ))}
    </div>
  );
}

/* Floating over the video, bottom-left. */
export function ChatOverlay({ messages, lifted }: { messages: ChatMsg[]; lifted: boolean }) {
  return (
    <ChatBubbles
      messages={messages}
      className={`pointer-events-none fixed left-3 z-20 flex flex-col items-start gap-1.5 w-[min(80vw,22rem)] pb-[env(safe-area-inset-bottom)] ${
        lifted ? 'bottom-[9.25rem] sm:bottom-[9.5rem]' : 'bottom-[5.5rem] sm:bottom-24'
      }`}
    />
  );
}

/* One slim input bar above the control bar. */
export function ChatComposer({ onSend, onShowAll }: { onSend: (text: string) => void; onShowAll: () => void }) {
  const t = useT();
  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
    inputRef.current?.focus();
  }

  return (
    <>
      {emojiOpen && (
        <div className="fixed inset-x-0 bottom-[8.5rem] sm:bottom-[10rem] z-30 flex justify-center px-3 pb-[env(safe-area-inset-bottom)]">
          <div className="w-full max-w-sm bg-white text-ink rounded-2xl shadow-2xl overflow-hidden">
            <EmojiPicker onPick={(e) => { setDraft((d) => d + e); inputRef.current?.focus(); }} />
          </div>
        </div>
      )}
      <form onSubmit={submit}
        className="fixed inset-x-0 bottom-[4.75rem] sm:bottom-[6.25rem] z-20 flex justify-center px-3 pb-[env(safe-area-inset-bottom)]">
        <div className="w-full max-w-md flex items-center gap-1.5 bg-black/60 backdrop-blur rounded-full px-1.5 py-1.5 text-white focus-within:ring-2 focus-within:ring-brand">
          <button type="button" onClick={() => setEmojiOpen(!emojiOpen)} aria-label={t('Emoji')} aria-pressed={emojiOpen}
            className="w-9 h-9 rounded-full grid place-items-center shrink-0 hover:bg-white/15">
            <Icon name="smile" />
          </button>
          <input ref={inputRef} value={draft} onChange={(e) => setDraft(e.target.value)}
            placeholder={t('Say something...')} aria-label={t('Message')} maxLength={500}
            className="flex-1 min-w-0 bg-transparent placeholder:text-white/50 focus:outline-none focus-visible:outline-none" />
          <button type="button" onClick={onShowAll} className="text-xs font-semibold text-white/80 hover:text-white px-2 shrink-0">
            {t('All')}
          </button>
          <button aria-label={t('Send')} disabled={!draft.trim()}
            className="w-9 h-9 rounded-full bg-brand text-ink grid place-items-center shrink-0 disabled:opacity-40">
            <Icon name="send" className="w-4 h-4" />
          </button>
        </div>
      </form>
    </>
  );
}

/* Full history: a half-height sheet on phones, a small panel on desktop. */
export function ChatHistory({ messages, onClose }: { messages: ChatMsg[]; onClose: () => void }) {
  const t = useT();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside role="dialog" aria-label={t('Chat history')}
      className="fixed inset-x-0 bottom-0 z-40 h-[55dvh] bg-white text-ink rounded-t-3xl shadow-2xl flex flex-col sm:inset-x-auto sm:right-5 sm:bottom-24 sm:w-80 sm:h-[60dvh] sm:rounded-3xl">
      <div className="h-14 px-5 flex items-center justify-between border-b border-ink/10 shrink-0">
        <h2 className="font-bold">{t('Chat')}</h2>
        <button onClick={onClose} aria-label={t('Close')} className="p-2 rounded-full hover:bg-sand">
          <Icon name="x" className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
        {messages.length === 0 && <p className="text-sm text-ink/50 text-center mt-6">{t('No messages yet. Say hello!')}</p>}
        {messages.map((m) => (
          <div key={m.id} className={m.me ? 'flex justify-end' : ''}>
            <div className={`max-w-[85%] px-4 py-2 rounded-2xl text-sm break-words ${m.me ? 'bg-ink text-white' : 'bg-sand'}`}>
              {!m.me && <p className="text-xs font-semibold text-ink/50">{m.from}</p>}
              {m.text}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </aside>
  );
}
