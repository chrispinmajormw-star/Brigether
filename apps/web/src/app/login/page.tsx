'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Centered } from '@/components/Centered';
import { AuthPanel } from '@/components/Panel';
import { useT } from '@/lib/i18n';

export default function LoginPage() {
  const t = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      await api.login({ email, password });
      router.push('/dashboard');
    } catch (err: any) { setError(err.message ?? t('Something went wrong')); }
    finally { setBusy(false); }
  }

  return (
    <Centered width="max-w-4xl" bare>
      <AuthPanel title={t('Welcome back')} subtitle={t('Sign in to start or join a meeting.')}>
      <form onSubmit={onSubmit} className="space-y-5">
        {error && <p role="alert" className="text-danger text-sm bg-danger/10 rounded-2xl px-4 py-2.5">{error}</p>}
        <label className="block">
          <span className="text-sm font-semibold">{t('Email')}</span>
          <input type="email" className="input mt-1.5" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">{t('Password')}</span>
          <input type="password" className="input mt-1.5" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        <button className="btn-accent w-full" disabled={busy}>{busy ? t('Signing in...') : t('Sign in')}</button>
      </form>
      <div className="mt-6 pt-6 border-t border-ink/5 space-y-3">
        <p className="text-sm text-ink/60">
          {t('New here?')} <Link href="/signup" className="font-semibold text-ink underline">{t('Create an account')}</Link>
        </p>
        <p className="text-sm text-ink/60">
          {t('Only joining a meeting?')} <Link href="/join" className="font-semibold text-ink underline">{t('Join with a code')}</Link>
        </p>
      </div>
      </AuthPanel>
    </Centered>
  );
}
