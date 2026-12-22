'use client';
import { useState } from 'react';
import type { AgendaItem } from '@/lib/api';
import { SidePanel } from './SidePanel';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

const newId = () => Math.random().toString(36).slice(2, 10);

export function AgendaList({
  items, canEdit, onChange,
}: { items: AgendaItem[]; canEdit: boolean; onChange?: (items: AgendaItem[]) => void }) {
  const t = useT();
  if (items.length === 0) return null;
  return (
    <ol className="space-y-1.5">
      {items.map((it, i) => (
        <li key={it.id} className={`flex items-start gap-2.5 rounded-2xl px-3 py-2 ${it.done ? 'bg-forest/5' : 'bg-sand/60'}`}>
          {canEdit ? (
            <button onClick={() => onChange?.(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
              role="checkbox" aria-checked={it.done} aria-label={`${it.done ? t('Untick') : t('Tick')}: ${it.text}`}
              className={`mt-0.5 w-5 h-5 rounded-md border-2 grid place-items-center shrink-0 ${it.done ? 'bg-forest border-forest text-white' : 'border-ink/30 bg-white'}`}>
              {it.done && <Icon name="check" className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <span className={`mt-0.5 w-5 h-5 rounded-md grid place-items-center shrink-0 text-[11px] font-bold ${it.done ? 'bg-forest text-white' : 'bg-white border border-ink/15'}`}>
              {it.done ? <Icon name="check" className="w-3.5 h-3.5" /> : i + 1}
            </span>
          )}
          <span className="flex-1 min-w-0">
            <span className={`text-sm break-words ${it.done ? 'line-through text-ink/45' : ''}`}>{it.text}</span>
            {it.by && <span className="block text-[11px] text-ink/45">{t('added by {name}', { name: it.by })}</span>}
          </span>
          {canEdit && (
            <button onClick={() => onChange?.(items.filter((x) => x.id !== it.id))} aria-label={t('Remove {name}', { name: it.text })}
              className="w-7 h-7 rounded-full hover:bg-white grid place-items-center shrink-0 text-ink/40 hover:text-danger">
              <Icon name="x" className="w-3.5 h-3.5" />
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}

export function AgendaPanel({
  isHost, items, onChange, onClose,
}: { isHost: boolean; items: AgendaItem[]; onChange: (items: AgendaItem[]) => void; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const done = items.filter((i) => i.done).length;

  function add(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || items.length >= 30) return;
    onChange(items.concat([{ id: newId(), text: t.slice(0, 150), done: false }]));
    setText('');
  }

  return (
    <SidePanel title={t('Agenda')} icon="agenda" onClose={onClose}
      subtitle={items.length ? t('{done} of {total} points done', { done, total: items.length }) : undefined}
      footer={isHost ? (
        <form onSubmit={add} className="flex gap-2">
          <input className="input !py-2.5" value={text} maxLength={150} placeholder={t('Add a point')} aria-label={t('Add an agenda point')}
            onChange={(e) => setText(e.target.value)} />
          <button className="h-11 px-4 rounded-full bg-brand text-ink text-sm font-bold shrink-0 disabled:opacity-40" disabled={!text.trim()}>{t('Add')}</button>
        </form>
      ) : undefined}>
      {items.length > 0 && (
        <div className="h-2 bg-sand rounded-full overflow-hidden mb-3" aria-hidden="true">
          <div className="h-full bg-forest rounded-full transition-all" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-ink/55 text-center mt-6">
          {isHost ? t('No agenda yet. Add the points you want to cover below.') : t('The host has not set an agenda for this meeting.')}
        </p>
      ) : (
        <AgendaList items={items} canEdit={isHost} onChange={onChange} />
      )}
      {isHost && items.length > 0 && <p className="text-xs text-ink/50 mt-3">{t('Tick points as you cover them. Everyone sees the progress.')}</p>}
    </SidePanel>
  );
}
