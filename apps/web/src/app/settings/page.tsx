'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icons';
import { sounds } from '@/lib/sounds';
import {
  getSettings, saveSettings, updateDisplayName, clearMyMeetings, deleteMyAccount,
} from '@/lib/settings';

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative w-12 h-7 rounded-full transition shrink-0 ${on ? 'bg-brand' : 'bg-ink/20'}`}>
      <span className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

function Row({
  icon, title, text, control, children,
}: { icon: string; title: string; text: string; control?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-10 h-10 rounded-2xl bg-sand grid place-items-center shrink-0"><Icon name={icon} /></span>
      <div className="flex-1 min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-ink/60">{text}</p>
        {children}
      </div>
      {control}
    </div>
  );
}

export default function SettingsPage() {
  const { user, loading, setUser } = useAuth(true);
  const router = useRouter();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [prefs, setPrefs] = useState({ lowData: false, sounds: true });
  const noteTimer = useRef<any>(null);

  useEffect(() => { setPrefs(getSettings()); }, []);
  useEffect(() => { if (user) setName(user.displayName); }, [user]);

  function flash(text: string) {
    setNote(text);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), 2200);
  }

  function change(patch: Partial<typeof prefs>) {
    setPrefs(saveSettings(patch));
    flash('Saved');
  }

  function saveName(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = name.trim().slice(0, 60);
    if (!n) { setError('Please enter a name.'); return; }
    if (updateDisplayName(n) && user) {
      setUser({ ...user, displayName: n });
      flash('Name saved');
    } else {
      setError('Could not save your name. Sign in again and try once more.');
    }
  }

  async function signOut() {
    await api.logout();
    router.push('/login');
  }

  function clearMeetings() {
    if (!window.confirm('Remove all meetings you created from this browser? You will no longer be able to host them.')) return;
    const n = clearMyMeetings();
    flash(n === 1 ? '1 meeting removed' : `${n} meetings removed`);
  }

  function deleteAccount() {
    if (!window.confirm('Delete your account and your meetings from this browser? This cannot be undone.')) return;
    if (deleteMyAccount()) router.push('/');
  }

  if (loading) return <AppShell><p className="text-ink/50">Loading…</p></AppShell>;

  return (
    <AppShell name={user?.displayName}>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Settings</h1>
      <p className="text-ink/60 mt-2 mb-8">Your profile and how your meetings start.</p>

      <div className="space-y-5 text-left max-w-xl mx-auto">
        <section className="card space-y-4" aria-labelledby="s-profile">
          <h2 id="s-profile" className="font-bold text-lg">Profile</h2>
          <form onSubmit={saveName} className="space-y-4">
            <label className="block">
              <span className="text-sm font-semibold">Your name</span>
              <input className="input mt-1.5" value={name} maxLength={60}
                onChange={(e) => setName(e.target.value)} autoComplete="name" />
              <span className="text-xs text-ink/50 mt-1 block">This is the name other people see in meetings.</span>
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Email</span>
              <input className="input mt-1.5 opacity-60" value={user?.email ?? ''} disabled />
            </label>
            {error && <p role="alert" className="text-danger text-sm bg-danger/10 rounded-2xl px-4 py-2.5">{error}</p>}
            <button className="btn-accent w-full sm:w-auto">Save name</button>
          </form>
        </section>

        <section className="card space-y-5" aria-labelledby="s-meetings">
          <h2 id="s-meetings" className="font-bold text-lg">Meetings</h2>

          <Row icon="signal" title="Join in low-data mode"
            text="Audio only, so a call uses far less data. You can still change it in the lobby."
            control={<Toggle on={prefs.lowData} onChange={(v) => change({ lowData: v })} label="Join in low-data mode" />} />

          <Row icon="volume" title="Notification sounds"
            text="A chime when people join, leave, send a message or knock to enter."
            control={<Toggle on={prefs.sounds} onChange={(v) => change({ sounds: v })} label="Notification sounds" />}>
            {prefs.sounds && (
              <button type="button" onClick={() => sounds.message()} className="mt-2 text-sm font-semibold underline">
                Play a test sound
              </button>
            )}
          </Row>

          <Row icon="micOff" title="Microphone and camera"
            text="They always start off. You turn them on when you are ready." />
        </section>

        <section className="card space-y-5" aria-labelledby="s-account">
          <h2 id="s-account" className="font-bold text-lg">Account and data</h2>
          <p className="text-sm text-ink/60">
            In this version your account and meetings are stored in this browser only. They do not follow you to another device.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <button onClick={signOut} className="btn-secondary"><Icon name="logout" className="w-4 h-4" /> Sign out</button>
            <button onClick={clearMeetings} className="btn-secondary"><Icon name="trash" className="w-4 h-4" /> Clear my meetings</button>
          </div>
          <button onClick={deleteAccount} className="text-sm font-semibold text-danger underline">
            Delete my account
          </button>
        </section>

        <section className="card space-y-2" aria-labelledby="s-privacy">
          <h2 id="s-privacy" className="font-bold text-lg inline-flex items-center gap-2"><Icon name="lock" className="w-4 h-4" /> Privacy</h2>
          <p className="text-sm text-ink/60">
            Calls and chat are encrypted between your device and the meeting server. They are not end-to-end encrypted.
            The host decides who is let in, and can mute or remove people.
          </p>
        </section>
      </div>

      {note && (
        <div role="status" className="fixed bottom-6 inset-x-0 flex justify-center z-40 px-4 pointer-events-none">
          <div className="bg-ink text-white font-semibold px-5 py-2.5 rounded-full shadow-2xl inline-flex items-center gap-2">
            <Icon name="check" className="w-4 h-4 text-brand" /> {note}
          </div>
        </div>
      )}
    </AppShell>
  );
}