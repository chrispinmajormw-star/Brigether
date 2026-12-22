'use client';
import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/* Short personal-room link: /r/?c=CODE opens that room's lobby. */
function Go() {
  const router = useRouter();
  const code = (useSearchParams().get('c') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  useEffect(() => {
    router.replace(code ? `/meeting/lobby?code=${code}` : '/join');
  }, [code, router]);
  return <main className="min-h-[100dvh] grid place-items-center text-ink/50">Opening the room...</main>;
}

export default function RoomLinkPage() {
  return <Suspense fallback={null}><Go /></Suspense>;
}
