'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { hasStoredSession } from '@/lib/session';
import { Logo } from './Icons';
import { useT } from '@/lib/i18n';

/*
  On the public home page: if this browser is signed in, go to the dashboard.
  While checking, cover the page so signed-in people never see "Sign in / Sign up" flash.
*/
export function RedirectIfSignedIn({ to = '/dashboard' }: { to?: string }) {
  const t = useT();
  const router = useRouter();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!hasStoredSession()) return; // guests see the home page straight away
    setChecking(true);
    let cancelled = false;
    api.me()
      .then(() => { if (!cancelled) router.replace(to); })
      .catch(() => { if (!cancelled) setChecking(false); }); // sign-in expired: show the home page
    return () => { cancelled = true; };
  }, [router, to]);

  if (!checking) return null;
  return (
    <div className="fixed inset-0 z-[60] bg-cream grid place-items-center" role="status" aria-label={t('Opening your dashboard...')}>
      <div className="text-center">
        <div className="motion-safe:animate-pulse inline-block"><Logo size="w-16 h-16" /></div>
        <p className="text-sm text-ink/50 mt-4">{t('Opening your dashboard...')}</p>
      </div>
    </div>
  );
}
