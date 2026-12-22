'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icons';
import { sounds } from '@/lib/sounds';
import { getSettings, saveSettings } from '@/lib/settings';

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
  const [prefs, setPrefs] = useState({ lowData: false, sounds: true, autoAudio: true });
  const [savingName, setSavingName] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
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

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = name.trim().slice(0, 60);
    if (!n) { setError('Please enter a name.'); return; }
    setSavingName(true);
    try {
      const u = await api.updateMe({ displayName: n });
      if (user) setUser({ ...user, displayName: u.displayName });
      flash('Name saved');
    } catch (err: any) {
      setError(err.message ?? 'Could not save your name. Try again.');
    } finally {
      setSavingName(false);
    }
  }

  async function signOut() {
    await api.logout().catch(() => {});
    router.push('/login');
  }

  async function clearMeetings() {
    if (!window.confirm('Delete all meetings you created? Their links will stop working. This cannot be undone.')) return;
    try {
      const { count } = await api.clearMyMeetings();
      flash(count === 1 ? '1 meeting deleted' : `${count} meetings deleted`);
    } catch (err: any) {
      flash(err.message ?? 'Could not delete your meetings');
    }
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleteErr(null);
    if (!deletePw) { setDeleteErr('Enter your password to confirm.'); return; }
    setDeleting(true);
    try {
      await api.deleteMe({ password: deletePw });
      router.replace('/');
    } catch (err: any) {
      setDeleteErr(err.message ?? 'Could not delete your account. Try again.');
      setDeleting(false);
    }
  }

  if (loading) return <AppShell><p className="text-ink/50">Loading...</p></AppShell>;

  return (
    <AppShell name={user?.displayName}>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Settings</h1>
      <p className="text-ink/60 mt-2 mb-8">Your profile and how your meetings start.</p>

      <div className="grid gap-5 lg:grid-cols-2 items-start text-left max-w-xl mx-auto lg:max-w-none">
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
            <button className="btn-accent w-full sm:w-auto" disabled={savingName}>{savingName ? 'Saving...' : 'Save name'}</button>
          </form>
        </section>

        <section className="card space-y-5" aria-labelledby="s-meetings">
          <h2 id="s-meetings" className="font-bold text-lg">Meetings</h2>

          <Row icon="signal" title="Join in low-data mode"
            text="Audio only, so a call uses far less data. You can still change it in the lobby."
            control={<Toggle on={prefs.lowData} onChange={(v) => change({ lowData: v })} label="Join in low-data mode" />} />

          <Row icon="signal" title="Save data on weak connections"
            text="Switch to audio only automatically when your connection gets weak. You can turn video back on any time."
            control={<Toggle on={prefs.autoAudio} onChange={(v) => change({ autoAudio: v })} label="Save data on weak connections" />} />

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
            Your account and meetings are stored securely on our servers, so they follow you to any device you sign in on.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <button onClick={signOut} className="btn-secondary"><Icon name="logout" className="w-4 h-4" /> Sign out</button>
            <button onClick={clearMeetings} className="btn-secondary"><Icon name="trash" className="w-4 h-4" /> Delete my meetings</button>
          </div>

          {!deleteOpen ? (
            <button onClick={() => setDeleteOpen(true)} className="text-sm font-semibold text-danger underline">
              Delete my account
            </button>
          ) : (
            <form onSubmit={deleteAccount} className="bg-danger/5 border border-danger/20 rounded-2xl p-4 space-y-3">
              <p className="font-semibold text-danger">Delete your account permanently?</p>
              <p className="text-sm text-ink/70">
                This deletes your profile, every meeting you created, and any invitations sent to your email.
                It cannot be undone.
              </p>
              <label className="block">
                <span className="text-sm font-semibold">Enter your password to confirm</span>
                <input type="password" className="input mt-1.5" value={deletePw} autoComplete="current-password"
                  onChange={(e) => setDeletePw(e.target.value)} autoFocus />
              </label>
              {deleteErr && <p role="alert" className="text-danger text-sm">{deleteErr}</p>}
              <div className="flex flex-col sm:flex-row gap-2">
                <button className="h-11 px-5 rounded-full bg-danger text-white font-semibold disabled:opacity-50" disabled={deleting}>
                  {deleting ? 'Deleting...' : 'Delete my account'}
                </button>
                <button type="button" className="btn-secondary" onClick={() => { setDeleteOpen(false); setDeletePw(''); setDeleteErr(null); }}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="card space-y-2" aria-labelledby="s-privacy">
          <h2 id="s-privacy" className="font-bold text-lg inline-flex items-center gap-2"><Icon name="lock" className="w-4 h-4" /> Privacy</h2>
          <p className="text-sm text-ink/60">
            Calls and chat are encrypted between your device and the meeting server. They are not end-to-end encrypted,
            and they are not recorded. The host decides who is let in, and can mute or remove people.
          </p>
          <p className="text-sm">
            <Link href="/privacy" className="font-semibold underline">Privacy Policy</Link>
            <span className="mx-2 text-ink/30">·</span>
            <Link href="/terms" className="font-semibold underline">Terms of Use</Link>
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
