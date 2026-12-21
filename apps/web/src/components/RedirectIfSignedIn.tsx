'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

/* On public pages: if this browser is already signed in, go to the dashboard. */
export function RedirectIfSignedIn({ to = '/dashboard' }: { to?: string }) {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    api.me()
      .then(() => { if (!cancelled) router.replace(to); })
      .catch(() => { /* not signed in: stay on this page */ });
    return () => { cancelled = true; };
  }, [router, to]);
  return null;
}
