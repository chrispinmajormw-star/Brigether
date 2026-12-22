'use client';
import type { CaptionLine } from '@/lib/captions';
import { useT } from '@/lib/i18n';

export function CaptionsOverlay({ lines, lifted, docked }: { lines: CaptionLine[]; lifted?: boolean; docked?: boolean }) {
  const t = useT();
  if (!lines.length) return null;
  const shown = lines.slice(-3);
  return (
    <div aria-live="polite" aria-label={t('Captions')}
      className={`fixed inset-x-0 z-20 flex justify-center px-3 pointer-events-none ${docked ? 'lg:pr-[24.5rem]' : ''} ${lifted ? 'bottom-[9.5rem] sm:bottom-44' : 'bottom-[5.25rem] sm:bottom-28'}`}>
      <div className="max-w-2xl w-full space-y-1.5">
        {shown.map((l) => (
          <p key={l.id} className="bg-black/75 backdrop-blur text-white rounded-2xl px-4 py-2 text-sm sm:text-base leading-snug">
            <span className={`font-bold mr-2 ${l.mine ? 'text-white/60' : 'text-brand'}`}>{l.mine ? t('You') : l.name}</span>
            {l.text}
          </p>
        ))}
      </div>
    </div>
  );
}
