'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Centered } from '@/components/Centered';
import { AuthPanel } from '@/components/Panel';
import { useT } from '@/lib/i18n';

export default function SignupPage() {
  const t = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      await api.signup({ email, password, displayName });
      router.push('/dashboard');
    } catch (err: any) { setError(err.message ?? t('Something went wrong')); }
    finally { setBusy(false); }
  }

  return (
    <Centered width="max-w-4xl" bare>
      <AuthPanel title={t('Create your account')} subtitle={t('Free to start. It takes under a minute.')}>
      <form onSubmit={onSubmit} className="space-y-3.5">
        {error && <p role="alert" className="text-danger text-sm bg-danger/10 rounded-2xl px-4 py-2.5">{error}</p>}
        <label className="block">
          <span className="text-sm font-semibold">{t('Your name')}</span>
          <input className="input mt-1 !py-2.5" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={60} autoComplete="name" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">{t('Email')}</span>
          <input type="email" className="input mt-1 !py-2.5" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">{t('Password')} <span className="font-normal text-xs text-ink/50">· {t('At least 8 characters')}</span></span>
          <input type="password" className="input mt-1 !py-2.5" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
        </label>
        <p className="text-xs text-ink/55 leading-snug">
          {t('By creating an account you confirm you are 13 or older and agree to the')}{' '}
          <Link href="/terms" className="underline">{t('Terms')}</Link> {t('and')}{' '}
          <Link href="/privacy" className="underline">{t('Privacy Policy')}</Link>.
        </p>
        <button className="btn-accent w-full" disabled={busy}>{busy ? t('Creating...') : t('Create account')}</button>
      </form>
      <p className="text-sm text-ink/60 mt-5 pt-4 border-t border-ink/5">
        {t('Already have an account?')} <Link href="/login" className="font-semibold text-ink underline">{t('Sign in')}</Link>
      </p>
      </AuthPanel>
    </Centered>
  );
}
