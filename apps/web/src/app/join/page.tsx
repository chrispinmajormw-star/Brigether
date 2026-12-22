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
import { AuthPanel, GroupLabel, Panel, PanelHeader, Tile } from '@/components/Panel';
import Link from 'next/link';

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
      <Panel>
        <PanelHeader icon="join" title={t('Join a meeting')} subtitle={t('Type the code you were given, or start your own.')} />
        <div className="grid gap-6 p-5 sm:p-8 md:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="[&>div]:max-w-none [&>div]:shadow-none [&>div]:rounded-3xl">
            <Door initial="join" busy={busy} onStart={startMeeting} />
          </div>
          <div className="space-y-2.5">
            <GroupLabel>{t('Good to know')}</GroupLabel>
            <Tile icon="link" title={t('Got a link?')} text={t('Just open it. It brings you straight to the meeting.')} />
            <Tile icon="door" title={t('The host lets you in')} text={t('You wait in the lobby until the host admits you.')} />
            <Tile icon="signal" title={t('Weak connection?')} text={t('Turn on low-data mode in the lobby to join with audio only.')} />
          </div>
        </div>
      </Panel>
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
    <Centered width="max-w-4xl">
      <AuthPanel title={t('Join a meeting')} subtitle={t('Type the code you were given. No account needed.')}>
        <div className="[&>div]:max-w-none [&>div]:shadow-none [&>div]:rounded-3xl">
          <Door guest initial="join" />
        </div>
        <p className="text-sm text-ink/60 mt-6 pt-6 border-t border-ink/5">
          {t('Want to host your own meetings?')} <Link href="/signup" className="font-semibold text-ink underline">{t('Create a free account')}</Link>
        </p>
      </AuthPanel>
    </Centered>
  );
}
