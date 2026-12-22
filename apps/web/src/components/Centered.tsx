'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, Logo } from './Icons';
import { hasStoredSession } from '@/lib/session';
import { useBack } from '@/lib/nav';
import { useT } from '@/lib/i18n';
import { LanguageSwitch } from './LanguageSwitch';

const rings = [
  { s: 380, d: 46, dot: 'bg-brand' },
  { s: 640, d: 78, dot: 'bg-forest' },
  { s: 900, d: 110, dot: 'bg-brand' },
  { s: 1180, d: 150, dot: 'bg-forest' },
];

export function Backdrop({ dark = false }: { dark?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      {rings.map((r) => (
        <div
          key={r.s}
          className={`absolute left-1/2 top-1/2 rounded-full border animate-orbit motion-reduce:animate-none ${dark ? 'border-white/10' : 'border-ink/10'}`}
          style={{ width: r.s, height: r.s, marginLeft: -r.s / 2, marginTop: -r.s / 2, animationDuration: `${r.d}s` }}
        >
          <span className={`absolute left-1/2 -top-1.5 -ml-1.5 w-3 h-3 rounded-full ${dark && r.dot === 'bg-forest' ? 'bg-white/50' : r.dot}`} />
        </div>
      ))}
    </div>
  );
}

/* Top bar for pages outside the main app (sign in, lobby, privacy...): back, logo, and Dashboard or Sign in. */
function TopBar() {
  const t = useT();
  const pathname = usePathname() ?? '';
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => { setSignedIn(hasStoredSession()); }, []);
  const home = signedIn ? '/dashboard' : '/';
  const back = useBack(home);
  const onAuthPage = pathname.startsWith('/login') || pathname.startsWith('/signup');

  return (
    <header className="relative z-20 px-3 pt-3 sm:pt-4">
      <nav className="max-w-3xl mx-auto bg-white/90 backdrop-blur border border-ink/10 shadow-lg shadow-ink/5 rounded-full p-1.5 flex items-center gap-1">
        <button onClick={back} aria-label={t('Go back')} title={t('Back')}
          className="w-10 h-10 rounded-full grid place-items-center hover:bg-sand transition shrink-0">
          <Icon name="back" className="w-5 h-5" />
        </button>
        <Link href={home} aria-label={signedIn ? t('Go to your dashboard') : t('Brigether home')} className="shrink-0">
          <Logo text size="w-8 h-8" />
        </Link>
        <span className="flex-1" />
        {signedIn ? (
          <Link href="/dashboard" className="px-4 py-2.5 rounded-full text-sm font-semibold bg-ink text-white hover:bg-ink/85 inline-flex items-center gap-1.5">
            <Icon name="home" className="w-4 h-4" /> <span className="hidden min-[380px]:inline">{t('Dashboard')}</span>
          </Link>
        ) : !onAuthPage ? (
          <Link href="/login" className="px-4 py-2.5 rounded-full text-sm font-semibold text-ink/70 hover:bg-sand">{t('Sign in')}</Link>
        ) : null}
      </nav>
    </header>
  );
}

/* bare: no top bar and tighter spacing, so the page fits on one screen (sign in, sign up). */
export function Centered({ children, width = 'max-w-md', bare = false }: { children: React.ReactNode; width?: string; bare?: boolean }) {
  return (
    <div className="relative min-h-[100dvh] flex flex-col">
      <Backdrop />
      {!bare && <TopBar />}
      <div className={`relative flex-1 grid place-items-center px-4 ${bare ? 'py-4 sm:py-6' : 'py-8'}`}>
        <main id="main" className={`relative z-10 w-full ${width}`}>
          {children}
          <p className={`text-center ${bare ? 'mt-4' : 'mt-8'}`}><LanguageSwitch /></p>
        </main>
      </div>
    </div>
  );
}
