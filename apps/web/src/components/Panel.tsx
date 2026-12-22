'use client';
import Link from 'next/link';
import { Icon, Logo } from './Icons';
import { useT } from '@/lib/i18n';

/* The shared look of Brigether pages: one white panel, a header strip,
   small capital group labels and bordered "tile" rows. */

export function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`text-left bg-white rounded-[2rem] shadow-xl shadow-ink/5 ring-1 ring-ink/5 overflow-clip ${className}`}>
      {children}
    </div>
  );
}

export function PanelHeader({ icon, title, subtitle, actions, eyebrow }: {
  icon: string; title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-5 sm:px-8 py-5 border-b border-ink/5">
      <span className="w-12 h-12 rounded-2xl bg-brand/15 text-brand-dark grid place-items-center shrink-0">
        <Icon name={icon} className="w-5 h-5" />
      </span>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45">{eyebrow}</p>}
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">{title}</h1>
        {subtitle && <div className="text-sm text-ink/55">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">{actions}</div>}
    </div>
  );
}

export function GroupLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45 mb-2 ${className}`}>{children}</p>;
}

/* A bordered row: icon, title, explanation, and something on the right. "on" tints it orange. */
export function Tile({ icon, title, text, on, right, children, className = '' }: {
  icon: string; title: React.ReactNode; text?: React.ReactNode; on?: boolean; right?: React.ReactNode;
  children?: React.ReactNode; className?: string;
}) {
  return (
    <div className={`flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 transition ${on ? 'bg-brand/10 border-brand/30' : 'bg-white border-ink/10'} ${className}`}>
      <span className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 ${on ? 'bg-white text-brand-dark' : 'bg-sand text-ink/70'}`}>
        <Icon name={icon} className="w-4 h-4" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-[15px] leading-tight">{title}</p>
        {text && <div className="text-[13px] text-ink/55 mt-0.5 leading-snug">{text}</div>}
        {children}
      </div>
      {right}
    </div>
  );
}

/* A number with a label, for the stat strip at the top of a page. */
export function Stat({ icon, label, value }: { icon: string; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-ink/10 px-4 py-3 flex items-center gap-3">
      <span className="w-9 h-9 rounded-xl bg-sand text-ink/70 grid place-items-center shrink-0"><Icon name={icon} className="w-4 h-4" /></span>
      <div className="min-w-0">
        <p className="text-lg font-extrabold leading-tight tabular-nums truncate">{value}</p>
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink/45 truncate">{label}</p>
      </div>
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative w-11 h-6 rounded-full transition shrink-0 ${on ? 'bg-brand' : 'bg-ink/20'}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

const POINTS = [
  { icon: 'signal', title: 'Made for slow networks', text: 'Quality adapts, and audio-only keeps you talking.' },
  { icon: 'link', title: 'No download', text: 'Share a code. Guests join from the browser.' },
  { icon: 'lock', title: 'Private by default', text: 'Encrypted calls, and you decide who joins.' },
];

/* Sign in, sign up and guest join: a dark welcome side and the form side. */
export function AuthPanel({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  const t = useT();
  return (
    <Panel className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="hidden md:flex flex-col bg-ink text-white p-8 relative overflow-hidden">
        <div aria-hidden="true" className="absolute -right-24 -bottom-24 w-72 h-72 rounded-full border border-white/10" />
        <div aria-hidden="true" className="absolute -right-10 -bottom-10 w-44 h-44 rounded-full border border-white/10" />
        <Link href="/" className="self-start"><Logo text light size="w-8 h-8" /></Link>
        <p className="text-2xl lg:text-3xl font-extrabold tracking-tight mt-8 leading-tight">{t('Meetings that work on any connection.')}</p>
        <ul className="mt-6 space-y-3.5 relative">
          {POINTS.map((p) => (
            <li key={p.icon} className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-white/10 text-brand grid place-items-center shrink-0"><Icon name={p.icon} className="w-4 h-4" /></span>
              <span>
                <span className="block font-semibold text-sm">{t(p.title)}</span>
                <span className="block text-[13px] text-white/55">{t(p.text)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="p-6 sm:p-8">
        {/* On phones the dark side is hidden, so the logo (a way back home) sits above the form. */}
        <Link href="/" className="md:hidden inline-block mb-4"><Logo text size="w-8 h-8" /></Link>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{title}</h1>
        <p className="text-ink/55 text-sm mt-1 mb-5">{subtitle}</p>
        {children}
      </div>
    </Panel>
  );
}
