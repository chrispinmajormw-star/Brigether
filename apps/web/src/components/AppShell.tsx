'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Icon, Logo } from './Icons';
import { Backdrop } from './Centered';
import { api } from '@/lib/api';
import { useBack } from '@/lib/nav';
import { useT } from '@/lib/i18n';

const TABS = [
  { href: '/dashboard', label: 'Home', icon: 'home' },
  { href: '/create', label: 'Create', icon: 'plus' },
  { href: '/join', label: 'Join', icon: 'join' },
  { href: '/notes', label: 'Notes', icon: 'note' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
];

function AccountMenu({ name }: { name: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  async function signOut() {
    setOpen(false);
    await api.logout().catch(() => {});
    router.push('/login');
  }

  const item = 'w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-semibold hover:bg-sand text-left';

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={t('Account menu')}
        className="flex items-center gap-1 rounded-full pl-1 pr-2 py-1 hover:bg-sand transition">
        <span className="w-8 h-8 rounded-full bg-brand text-ink font-bold grid place-items-center">{name.charAt(0).toUpperCase()}</span>
        <Icon name="chevronDown" className="w-4 h-4 text-ink/50" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-60 bg-white border border-ink/10 rounded-3xl shadow-2xl shadow-ink/10 p-2 z-50 text-left">
          <p className="px-3 pt-2 pb-3 text-sm">
            <span className="block text-xs text-ink/50">{t('Signed in as')}</span>
            <span className="font-bold truncate block">{name}</span>
          </p>
          <Link role="menuitem" href="/settings" onClick={() => setOpen(false)} className={item}><Icon name="settings" className="w-4 h-4" /> {t('Settings')}</Link>
          <Link role="menuitem" href="/privacy" onClick={() => setOpen(false)} className={item}><Icon name="lock" className="w-4 h-4" /> {t('Privacy Policy')}</Link>
          <Link role="menuitem" href="/terms" onClick={() => setOpen(false)} className={item}><Icon name="file" className="w-4 h-4" /> {t('Terms of Use')}</Link>
          <div className="h-px bg-ink/10 my-1.5" />
          <button role="menuitem" onClick={signOut} className={`${item} text-danger`}><Icon name="logout" className="w-4 h-4" /> {t('Sign out')}</button>
        </div>
      )}
    </div>
  );
}

export function AppShell({ children, name }: { children: React.ReactNode; name?: string }) {
  const t = useT();
  const pathname = usePathname() ?? '';
  const back = useBack('/dashboard');
  const onHome = pathname === '/dashboard' || pathname === '/dashboard/';
  const active = (href: string) => pathname.startsWith(href);

  return (
    <div className="relative min-h-[100dvh]">
      <Backdrop />

      <header className="sticky top-0 z-30 px-3 pt-3 sm:pt-4">
        <nav aria-label="Main"
          className="max-w-5xl mx-auto bg-white/90 backdrop-blur border border-ink/10 shadow-lg shadow-ink/5 rounded-full p-1.5 flex items-center gap-1 sm:grid sm:grid-cols-[1fr_auto_1fr]">
          {/* left: back + logo */}
          <div className="flex items-center gap-1 min-w-0">
            {!onHome && (
              <button onClick={back} aria-label={t('Go back')} title={t('Back')}
                className="w-10 h-10 rounded-full grid place-items-center hover:bg-sand transition shrink-0">
                <Icon name="back" className="w-5 h-5" />
              </button>
            )}
            <Link href="/dashboard" aria-label={t('Brigether home')} className={`shrink-0 ${onHome ? 'pl-1.5' : ''}`}>
              <Logo size="w-8 h-8" text />
            </Link>
          </div>

          {/* centre: sections (computers and tablets) */}
          <div className="hidden sm:flex items-center justify-center gap-1 bg-sand/70 rounded-full p-1">
            {TABS.slice(0, 4).map((tab) => (
              <Link key={tab.href} href={tab.href} aria-current={active(tab.href) ? 'page' : undefined}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition inline-flex items-center gap-1.5 ${active(tab.href) ? 'bg-ink text-white shadow' : 'text-ink/70 hover:bg-white'}`}>
                <Icon name={tab.icon} className="w-4 h-4" /> {t(tab.label)}
              </Link>
            ))}
          </div>

          {/* right: account */}
          <div className="flex items-center justify-end flex-1 sm:flex-none">
            {name && <AccountMenu name={name} />}
          </div>
        </nav>
      </header>

      <main id="main" className="relative z-10 max-w-5xl mx-auto px-3 pt-8 sm:pt-12 pb-28 sm:pb-16 text-center">{children}</main>

      {/* Bottom tab bar on phones */}
      <nav aria-label={t('Sections')}
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-ink/10 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {TABS.map((tab) => {
            const on = active(tab.href);
            return (
              <Link key={tab.href} href={tab.href} aria-current={on ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${on ? 'text-ink' : 'text-ink/50'}`}>
                <span className={`w-11 h-7 rounded-full grid place-items-center ${on ? 'bg-brand/20' : ''}`}>
                  <Icon name={tab.icon} className="w-5 h-5" />
                </span>
                <span className="truncate max-w-full px-0.5">{t(tab.label)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
