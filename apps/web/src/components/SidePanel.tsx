'use client';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

/* The right-hand drawer used by Notes, Polls and Q&A (a bottom sheet on phones). */
export function SidePanel({
  title, icon, subtitle, onClose, children, footer,
}: {
  title: string; icon: string; subtitle?: React.ReactNode; onClose: () => void;
  children: React.ReactNode; footer?: React.ReactNode;
}) {
  const t = useT();
  return (
    <aside aria-label={title}
      className="fixed z-40 bg-white text-ink shadow-2xl flex flex-col inset-x-0 bottom-0 top-16 rounded-t-3xl sm:inset-x-auto sm:right-4 sm:top-20 sm:bottom-28 sm:w-[22rem] sm:rounded-3xl">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <div className="min-w-0">
          <h2 className="font-bold inline-flex items-center gap-2"><Icon name={icon} className="w-4 h-4" /> {title}</h2>
          {subtitle && <div className="text-xs text-ink/50">{subtitle}</div>}
        </div>
        <button onClick={onClose} aria-label={t('Close')} className="w-9 h-9 rounded-full hover:bg-sand grid place-items-center shrink-0">
          <Icon name="x" className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-2">{children}</div>
      {footer && <div className="p-4 pt-2 border-t border-ink/5">{footer}</div>}
    </aside>
  );
}
