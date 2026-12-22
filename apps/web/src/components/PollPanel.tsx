'use client';
import { useState } from 'react';
import type { PollView } from '@/lib/meetingTools';
import { SidePanel } from './SidePanel';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

function Bars({ poll, showNames }: { poll: PollView; showNames: boolean }) {
  const t = useT();
  const counts = poll.counts ?? poll.options.map(() => 0);
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <ul className="space-y-2.5">
      {poll.options.map((o, i) => {
        const pct = total ? Math.round((counts[i] / total) * 100) : 0;
        const names = showNames ? Object.values(poll.votes ?? {}).filter((v) => v.option === i).map((v) => v.name) : [];
        return (
          <li key={i}>
            <div className="flex justify-between text-sm font-semibold">
              <span className="truncate pr-2">{o}{poll.mine === i && <span className="ml-1.5 text-xs text-brand-dark">({t('you')})</span>}</span>
              <span className="tabular-nums shrink-0">{counts[i]} · {pct}%</span>
            </div>
            <div className="h-2.5 bg-sand rounded-full overflow-hidden mt-1">
              <div className="h-full bg-brand rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            {names.length > 0 && <p className="text-xs text-ink/50 mt-1 truncate" title={names.join(', ')}>{names.join(', ')}</p>}
          </li>
        );
      })}
      <li className="text-xs text-ink/50 pt-1">{t('{n} answers', { n: total })}</li>
    </ul>
  );
}

export function PollAnswer({ poll, onVote }: { poll: PollView; onVote: (i: number) => void }) {
  return (
    <div className="space-y-2">
      {poll.options.map((o, i) => (
        <button key={i} onClick={() => onVote(i)} disabled={!poll.open} aria-pressed={poll.mine === i}
          className={`w-full min-h-11 px-4 py-2 rounded-2xl text-sm font-semibold text-left transition inline-flex items-center gap-2 ${poll.mine === i ? 'bg-ink text-white' : 'bg-sand hover:bg-ink/10'} disabled:opacity-60`}>
          <span className={`w-5 h-5 rounded-full border-2 grid place-items-center shrink-0 ${poll.mine === i ? 'border-brand bg-brand' : 'border-ink/30'}`}>
            {poll.mine === i && <Icon name="check" className="w-3 h-3 text-ink" />}
          </span>
          {o}
        </button>
      ))}
    </div>
  );
}

export function PollPanel({
  isHost, poll, peerCount, onStart, onEnd, onClear, onVote, onClose,
}: {
  isHost: boolean; poll: PollView | null; peerCount: number;
  onStart: (q: string, options: string[]) => void; onEnd: (share: boolean) => void; onClear: () => void;
  onVote: (i: number) => void; onClose: () => void;
}) {
  const t = useT();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>([t('Yes'), t('No')]);
  const [error, setError] = useState<string | null>(null);

  function start(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (!q) { setError(t('Type a question.')); return; }
    if (opts.length < 2) { setError(t('Give at least two answers.')); return; }
    setError(null);
    onStart(q, opts);
    setQuestion('');
    setOptions([t('Yes'), t('No')]);
  }

  /* ---------- participants ---------- */
  if (!isHost) {
    return (
      <SidePanel title={t('Poll')} icon="poll" onClose={onClose}>
        {!poll ? (
          <p className="text-sm text-ink/55 mt-4 text-center">{t('No poll right now. When the host asks something, it appears here.')}</p>
        ) : (
          <div className="space-y-4">
            <p className="font-semibold">{poll.question}</p>
            {poll.open ? (
              <>
                <PollAnswer poll={poll} onVote={onVote} />
                <p className="text-xs text-ink/50">{poll.mine === undefined ? t('Tap an answer. You can change it until the poll ends.') : t('Thanks. You can change your answer until the poll ends.')}</p>
              </>
            ) : poll.shared && poll.counts ? (
              <Bars poll={poll} showNames={false} />
            ) : (
              <p className="text-sm text-ink/55">{t('The poll has ended.')}</p>
            )}
          </div>
        )}
      </SidePanel>
    );
  }

  /* ---------- host ---------- */
  if (poll) {
    return (
      <SidePanel title={t('Poll')} icon="poll" onClose={onClose}
        subtitle={poll.open ? <span className="text-brand-dark font-semibold">{t('Live · {n} can answer', { n: peerCount })}</span> : t('Ended')}
        footer={poll.open ? (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => onEnd(false)} className="h-10 rounded-full bg-sand hover:bg-ink/10 text-sm font-semibold">{t('End poll')}</button>
            <button onClick={() => onEnd(true)} className="h-10 rounded-full bg-ink text-white text-sm font-semibold">{t('End and share')}</button>
          </div>
        ) : (
          <button onClick={onClear} className="w-full h-10 rounded-full bg-brand text-ink text-sm font-bold">{t('New poll')}</button>
        )}>
        <div className="space-y-4">
          <p className="font-semibold">{poll.question}</p>
          <Bars poll={poll} showNames />
          {poll.open && (
            <div className="border-t border-ink/10 pt-3">
              <p className="text-xs font-semibold text-ink/50 mb-2">{t('Your answer (optional)')}</p>
              <PollAnswer poll={poll} onVote={onVote} />
            </div>
          )}
          {!poll.open && <p className="text-xs text-ink/50">{poll.shared ? t('Results were shared with everyone.') : t('Only you saw the results.')}</p>}
        </div>
      </SidePanel>
    );
  }

  return (
    <SidePanel title={t('New poll')} icon="poll" onClose={onClose}>
      <form id="poll-form" onSubmit={start} className="space-y-3">
        <label className="block">
          <span className="text-sm font-semibold">{t('Question')}</span>
          <input className="input mt-1.5" value={question} maxLength={200} autoFocus
            placeholder={t('e.g. Shall we meet again on Friday?')} onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <div>
          <span className="text-sm font-semibold">{t('Answers')}</span>
          <div className="space-y-2 mt-1.5">
            {options.map((o, i) => (
              <div key={i} className="flex gap-2">
                <input className="input !py-2.5" value={o} maxLength={60} aria-label={t('Answer {n}', { n: i + 1 })}
                  onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} />
                {options.length > 2 && (
                  <button type="button" onClick={() => setOptions(options.filter((_, j) => j !== i))} aria-label={t('Remove answer {n}', { n: i + 1 })}
                    className="w-11 h-11 rounded-full hover:bg-sand grid place-items-center shrink-0"><Icon name="x" className="w-4 h-4" /></button>
                )}
              </div>
            ))}
          </div>
          {options.length < 5 && (
            <button type="button" onClick={() => setOptions(options.concat(['']))} className="mt-2 text-sm font-semibold underline">
              {t('Add an answer')}
            </button>
          )}
        </div>
        {error && <p role="alert" className="text-danger text-sm">{error}</p>}
        <button className="w-full h-11 rounded-full bg-brand text-ink text-sm font-bold">{t('Start poll')}</button>
        <p className="text-xs text-ink/50">{t('Everyone gets a pop-up to tap their answer. You see the numbers live and decide whether to share them.')}</p>
      </form>
    </SidePanel>
  );
}

/* Pop-up for participants when a poll starts and the poll panel is closed. */
export function PollPopup({ poll, onVote, onOpen, docked }: { poll: PollView; onVote: (i: number) => void; onOpen: () => void; docked?: boolean }) {
  const t = useT();
  return (
    <div className={`fixed bottom-[5.25rem] sm:bottom-28 inset-x-0 z-30 flex justify-center px-3 pointer-events-none ${docked ? 'lg:pr-[24.5rem]' : ''}`}>
      <div role="dialog" aria-label={t('Poll')} className="pointer-events-auto bg-white text-ink rounded-3xl shadow-2xl p-4 w-full max-w-sm space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-brand-dark inline-flex items-center gap-1.5"><Icon name="poll" className="w-3.5 h-3.5" /> {t('Poll')}</p>
        <p className="font-semibold">{poll.question}</p>
        <PollAnswer poll={poll} onVote={onVote} />
        <button onClick={onOpen} className="text-xs underline text-ink/60">{poll.mine === undefined ? t('Open poll panel') : t('Answer saved · open poll panel')}</button>
      </div>
    </div>
  );
}
