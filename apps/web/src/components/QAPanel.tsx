'use client';
import { useState } from 'react';
import type { Question } from '@/lib/meetingTools';
import { SidePanel } from './SidePanel';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

export function QAPanel({
  isHost, myId, questions, onAsk, onUpvote, onAnswered, onDismiss, onClose,
}: {
  isHost: boolean; myId: string; questions: Question[];
  onAsk: (text: string, anonymous: boolean) => void; onUpvote: (id: string) => void;
  onAnswered: (id: string) => void; onDismiss: (id: string) => void; onClose: () => void;
}) {
  const t = useT();
  const [text, setText] = useState('');
  const [anon, setAnon] = useState(false);
  const [tab, setTab] = useState<'open' | 'answered'>('open');

  const open = questions.filter((q) => !q.answered).sort((a, b) => b.votes.length - a.votes.length || a.at - b.at);
  const answered = questions.filter((q) => q.answered).sort((a, b) => b.at - a.at);
  const list = tab === 'open' ? open : answered;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onAsk(text, anon);
    setText('');
    setTab('open');
  }

  return (
    <SidePanel title={t('Q&A')} icon="qa" onClose={onClose}
      subtitle={t('{open} open · {answered} answered', { open: open.length, answered: answered.length })}
      footer={
        <form onSubmit={submit} className="space-y-2">
          <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 300))} rows={2}
            placeholder={t('Ask a question')} aria-label={t('Ask a question')}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(e as any); } }}
            className="w-full p-3 rounded-2xl bg-sand/60 border border-ink/10 resize-none text-sm focus:outline-none focus:ring-2 focus:ring-brand" />
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-orange-600" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
              {t('Ask anonymously')}
            </label>
            <button className="h-9 px-4 rounded-full bg-brand text-ink text-sm font-bold disabled:opacity-40" disabled={!text.trim()}>{t('Ask')}</button>
          </div>
        </form>
      }>
      <div className="grid grid-cols-2 bg-sand rounded-full p-1 mb-3 text-sm font-semibold" role="tablist">
        {(['open', 'answered'] as const).map((tb) => (
          <button key={tb} role="tab" aria-selected={tab === tb} onClick={() => setTab(tb)}
            className={`py-1.5 rounded-full transition ${tab === tb ? 'bg-ink text-white' : 'text-ink/60'}`}>
            {tb === 'open' ? t('Questions ({n})', { n: open.length }) : t('Answered ({n})', { n: answered.length })}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="text-sm text-ink/55 text-center mt-6">
          {tab === 'open' ? t('No questions yet. Ask the first one below.') : t('Nothing answered yet.')}
        </p>
      ) : (
        <ul className="space-y-2">
          {list.map((q) => {
            const voted = q.votes.includes(myId);
            return (
              <li key={q.id} className="bg-sand/50 rounded-2xl p-3">
                <div className="flex gap-3">
                  <button onClick={() => onUpvote(q.id)} disabled={q.answered} aria-pressed={voted}
                    aria-label={voted ? t('Remove your vote') : t('Vote for this question')}
                    className={`w-11 shrink-0 rounded-xl flex flex-col items-center justify-center py-1 text-xs font-bold transition ${voted ? 'bg-brand text-ink' : 'bg-white hover:bg-ink/5'} disabled:opacity-60`}>
                    <Icon name="chevronRight" className="w-4 h-4 -rotate-90" />
                    {q.votes.length}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm whitespace-pre-wrap break-words">{q.text}</p>
                    <p className="text-xs text-ink/50 mt-1">{q.author ?? t('Anonymous')}{q.authorId === myId && ` (${t('you')})`}</p>
                  </div>
                </div>
                {isHost && !q.answered && (
                  <div className="flex gap-2 mt-2 pl-14">
                    <button onClick={() => onAnswered(q.id)} className="h-8 px-3 rounded-full bg-forest text-white text-xs font-semibold">{t('Mark answered')}</button>
                    <button onClick={() => onDismiss(q.id)} className="h-8 px-3 rounded-full bg-white text-xs font-semibold hover:bg-ink/10">{t('Dismiss')}</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SidePanel>
  );
}
