'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Centered } from '@/components/Centered';
import { AppShell } from '@/components/AppShell';
import { Door } from '@/components/Door';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { hasStoredSession } from '@/lib/session';
import { useT } from '@/lib/i18n';

function SignedInJoin() {
  const t = useT();
  const { user, loading } = useAuth(false);
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function startMeeting(title: string) {
    setBusy(true);
    try {
      const m = await api.createMeeting({ title });
      router.push(`/meeting/lobby?code=${m.code}`);
    } catch (err: any) { alert(err.message); }
    finally { setBusy(false); }
  }

  if (loading) return <AppShell><p className="text-ink/50">{t('Loading...')}</p></AppShell>;
  return (
    <AppShell name={user?.displayName}>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{t('Join a meeting')}</h1>
      <p className="text-ink/60 mt-2 mb-8">{t('Type the code you were given, or start your own.')}</p>
      <Door initial="join" busy={busy} onStart={startMeeting} />
    </AppShell>
  );
}

export default function JoinPage() {
  const t = useT();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => { setSignedIn(hasStoredSession()); }, []);

  if (signedIn === null) return null;
  if (signedIn) return <SignedInJoin />;
  return (
    <Centered>
      <h1 className="text-2xl font-extrabold text-center mb-6">{t('Join a meeting')}</h1>
      <Door guest initial="join" />
    </Centered>
  );
}
