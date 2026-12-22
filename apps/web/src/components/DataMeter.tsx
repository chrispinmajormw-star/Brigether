'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(0, Math.round(n / 1024))} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const QUALITY: Record<string, { label: string; tone: string }> = {
  excellent: { label: 'Strong', tone: 'text-emerald-300' },
  good: { label: 'Good', tone: 'text-emerald-300' },
  poor: { label: 'Weak', tone: 'text-amber-300' },
  lost: { label: 'Lost', tone: 'text-red-300' },
};

/* Header badge: data used so far. Tap for details and the audio-only switch. */
export function DataMeter({
  getUsage, quality, audioOnly, onAudioOnly, autoAudio, onAutoAudio,
}: {
  getUsage: () => Promise<{ sent: number; received: number }>;
  quality: string; audioOnly: boolean; onAudioOnly: (on: boolean) => void;
  autoAudio: boolean; onAutoAudio: (on: boolean) => void;
}) {
  const t = useT();
  const [usage, setUsage] = useState({ sent: 0, received: 0 });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const tick = () => getUsage().then((u) => { if (alive) setUsage(u); }).catch(() => {});
    tick();
    const t = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(t); };
  }, [getUsage]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const total = usage.sent + usage.received;
  const q = QUALITY[quality] ?? { label: 'Checking...', tone: 'text-white/60' };
  const row = 'flex items-center justify-between gap-3 text-sm';

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t('Data used: {amount}', { amount: formatBytes(total) })} title={t('Data used in this call')}
        className={`px-2.5 py-1.5 rounded-full inline-flex items-center gap-1.5 font-medium tabular-nums ${audioOnly ? 'bg-brand/25 text-brand' : 'bg-white/10 hover:bg-white/20'}`}>
        <Icon name="signal" className={`w-4 h-4 ${q.tone}`} />
        <span>{formatBytes(total)}</span>
      </button>
      {open && (
        <div className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 sm:right-auto mt-2 w-72 bg-white text-ink rounded-3xl shadow-2xl p-4 z-50 space-y-3 text-left">
          <p className="font-bold">{t('Data used in this call')}</p>
          <div className={row}><span className="text-ink/60">{t('Downloaded')}</span><span className="font-semibold tabular-nums">{formatBytes(usage.received)}</span></div>
          <div className={row}><span className="text-ink/60">{t('Uploaded')}</span><span className="font-semibold tabular-nums">{formatBytes(usage.sent)}</span></div>
          <div className={row}><span className="text-ink/60">{t('Connection')}</span><span className="font-semibold">{t(q.label)}</span></div>
          <div className="h-px bg-ink/10" />
          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <span>
              <span className="block text-sm font-semibold">{t('Audio only')}</span>
              <span className="block text-xs text-ink/55">{t('Stops video, saves most of your data. Shared screens still show.')}</span>
            </span>
            <input type="checkbox" className="mt-1 w-5 h-5 accent-orange-600 shrink-0" checked={audioOnly} onChange={(e) => onAudioOnly(e.target.checked)} />
          </label>
          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <span>
              <span className="block text-sm font-semibold">{t('Switch automatically')}</span>
              <span className="block text-xs text-ink/55">{t('Go audio only when my connection gets weak.')}</span>
            </span>
            <input type="checkbox" className="mt-1 w-5 h-5 accent-orange-600 shrink-0" checked={autoAudio} onChange={(e) => onAutoAudio(e.target.checked)} />
          </label>
        </div>
      )}
    </div>
  );
}
