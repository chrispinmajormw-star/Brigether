'use client';
import { useEffect, useRef } from 'react';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

type Item = { id: string; icon: string; label: string; hint: string; badge?: number; danger?: boolean };

export function ToolsMenu({ items, onPick, onClose }: { items: Item[]; onPick: (id: string) => void; onClose: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const t = setTimeout(() => document.addEventListener('mousedown', away), 0);
    document.addEventListener('keydown', esc);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [onClose]);

  return (
    <div ref={ref} role="menu" aria-label={t('Meeting tools')}
      className="fixed top-[4.25rem] inset-x-0 mx-auto w-[min(20rem,calc(100vw-1.5rem))] z-50 bg-white text-ink rounded-3xl shadow-2xl p-2">
      {items.map((it) => (
        <button key={it.id} role="menuitem" onClick={() => onPick(it.id)}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-sand text-left">
          <span className={`w-10 h-10 rounded-2xl grid place-items-center shrink-0 ${it.danger ? 'bg-danger text-white' : 'bg-sand'}`}>
            <Icon name={it.icon} className="w-5 h-5" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-semibold text-sm">{it.label}</span>
            <span className="block text-xs text-ink/55">{it.hint}</span>
          </span>
          {!!it.badge && <span className="min-w-6 h-6 px-1.5 rounded-full bg-brand text-ink text-xs font-bold grid place-items-center">{it.badge}</span>}
        </button>
      ))}
    </div>
  );
}
