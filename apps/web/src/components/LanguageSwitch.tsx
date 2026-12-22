'use client';
import { setLang, useLang } from '@/lib/i18n';
import type { Lang } from '@/lib/i18n';

const OPTIONS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'ny', label: 'Chichewa' },
];

/* Small "English · Chichewa" switch (footer, top bar) or two big buttons (Settings). */
export function LanguageSwitch({ big = false }: { big?: boolean }) {
  const lang = useLang();
  if (big) {
    return (
      <div className="grid grid-cols-2 bg-sand rounded-full p-1 text-sm font-semibold" role="radiogroup" aria-label="Language / Chilankhulo">
        {OPTIONS.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={lang === o.id} onClick={() => setLang(o.id)}
            className={`py-2 rounded-full transition ${lang === o.id ? 'bg-ink text-white' : 'text-ink/60 hover:text-ink'}`}>
            {o.label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-sm" role="radiogroup" aria-label="Language / Chilankhulo">
      {OPTIONS.map((o, i) => (
        <span key={o.id} className="inline-flex items-center gap-2">
          {i > 0 && <span aria-hidden="true" className="text-ink/30">·</span>}
          <button type="button" role="radio" aria-checked={lang === o.id} onClick={() => setLang(o.id)}
            className={lang === o.id ? 'font-bold text-ink' : 'underline text-ink/60 hover:text-ink'}>
            {o.label}
          </button>
        </span>
      ))}
    </span>
  );
}
