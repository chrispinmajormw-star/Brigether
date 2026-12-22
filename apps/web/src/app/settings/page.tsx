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
import { useT } from '@/lib/i18n';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { setTheme, useTheme } from '@/lib/theme';
import type { Theme } from '@/lib/theme';

type SectionId = 'profile' | 'room' | 'appearance' | 'language' | 'meetings' | 'privacy' | 'account';

/* The left-hand menu, in groups. */
const NAV: { group: string; items: { id: SectionId; icon: string; label: string }[] }[] = [
  { group: 'Your account', items: [
    { id: 'profile', icon: 'user', label: 'Profile' },
    { id: 'room', icon: 'door', label: 'Personal room' },
  ] },
  { group: 'Preferences', items: [
    { id: 'meetings', icon: 'video', label: 'Meetings' },
    { id: 'appearance', icon: 'screen', label: 'Appearance' },
    { id: 'language', icon: 'chat', label: 'Language' },
  ] },
  { group: 'Security', items: [
    { id: 'privacy', icon: 'lock', label: 'Privacy' },
    { id: 'account', icon: 'trash', label: 'Account and data' },
  ] },
];
const IDS = NAV.flatMap((g) => g.items.map((i) => i.id));

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative w-11 h-6 rounded-full transition shrink-0 ${on ? 'bg-brand' : 'bg-ink/20'}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

/* Small capital label above a group of setting rows. */
function GroupLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45 mb-2 mt-7 first:mt-0">{children}</p>;
}

/* One setting: a bordered tile with an icon, a title, a short explanation and (optionally) a switch.
   Tiles that are switched on get a soft tint so you can see at a glance what is on. */
function Row({
  icon, title, text, on, control, children,
}: { icon: string; title: string; text: string; on?: boolean; control?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className={`flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 transition ${on ? 'bg-brand/10 border-brand/25' : 'bg-white border-ink/10'}`}>
      <span className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 ${on ? 'bg-white text-brand-dark' : 'bg-sand text-ink/70'}`}>
        <Icon name={icon} className="w-4 h-4" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-[15px] leading-tight">{title}</p>
        <p className="text-[13px] text-ink/55 mt-0.5 leading-snug">{text}</p>
        {children}
      </div>
      {control}
    </div>
  );
}

/* A tiny drawing of the page in each theme, for the Appearance choices. */
function ThemePreview({ mode }: { mode: Theme }) {
  const part = (dark: boolean) => (
    <div className={`h-full p-2.5 space-y-1.5 ${dark ? 'bg-[#141210]' : 'bg-[#FAF6EF]'}`}>
      <div className={`h-2.5 w-2/3 rounded-full ${dark ? 'bg-[#F2EDE6]/80' : 'bg-[#17130F]/80'}`} />
      <div className={`rounded-lg p-1.5 space-y-1 ${dark ? 'bg-[#1E1A16]' : 'bg-[#FFFFFF]'}`}>
        <div className={`h-1.5 w-4/5 rounded-full ${dark ? 'bg-[#F2EDE6]/30' : 'bg-[#17130F]/20'}`} />
        <div className={`h-1.5 w-3/5 rounded-full ${dark ? 'bg-[#F2EDE6]/30' : 'bg-[#17130F]/20'}`} />
      </div>
      <div className="h-3 w-1/2 rounded-full bg-[#F4631E]" />
    </div>
  );
  return (
    <div className="h-24 rounded-xl overflow-hidden ring-1 ring-ink/10 grid" style={{ gridTemplateColumns: mode === 'system' ? '1fr 1fr' : '1fr' }}>
      {mode === 'system' ? <>{part(false)}{part(true)}</> : part(mode === 'dark')}
    </div>
  );
}

function SectionHead({ title, text }: { title: string; text?: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-extrabold tracking-tight">{title}</h2>
      {text && <p className="text-sm text-ink/55 mt-1 max-w-lg">{text}</p>}
    </div>
  );
}

export default function SettingsPage() {
  const t = useT();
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
  const [room, setRoom] = useState<string | null>(null);
  const [roomDraft, setRoomDraft] = useState('');
  const [roomErr, setRoomErr] = useState<string | null>(null);
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomCopied, setRoomCopied] = useState(false);
  const [tab, setTab] = useState<SectionId>('profile');
  const theme = useTheme();

  // Remember the open section in the address (#meetings), so a refresh or a shared link opens the same place.
  useEffect(() => {
    const h = window.location.hash.slice(1) as SectionId;
    if (IDS.includes(h)) setTab(h);
  }, []);
  function openTab(id: SectionId) {
    setTab(id);
    history.replaceState(null, '', `#${id}`);
  }

  useEffect(() => { setPrefs(getSettings()); }, []);
  useEffect(() => { if (user) setName(user.displayName); }, [user]);
  useEffect(() => {
    if (!user) return;
    api.getRoom().then((r) => { setRoom(r.code); setRoomDraft(r.code ?? suggestCode(user.displayName)); }).catch(() => {});
  }, [user]);

  function suggestCode(n: string) {
    const base = n.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
    return (base.length >= 4 ? base : (base + 'ROOM').slice(0, 8));
  }
  const roomLink = (c: string) => `${typeof window !== 'undefined' ? window.location.origin : ''}${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/r/?c=${c}`;

  async function saveRoom(e: React.FormEvent) {
    e.preventDefault();
    setRoomErr(null);
    const c = roomDraft.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(c)) { setRoomErr(t('Use 4 to 12 letters or numbers, no spaces.')); return; }
    setRoomBusy(true);
    try {
      const r = await api.setRoom(c);
      setRoom(r.code); setRoomDraft(r.code);
      flash(t('Personal room saved'));
    } catch (err: any) { setRoomErr(err.message ?? t('Could not save it. Try another code.')); }
    finally { setRoomBusy(false); }
  }

  async function copyRoom() {
    if (!room) return;
    try { await navigator.clipboard.writeText(roomLink(room)); setRoomCopied(true); setTimeout(() => setRoomCopied(false), 1500); } catch {}
  }

  function flash(text: string) {
    setNote(text);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), 2200);
  }

  function change(patch: Partial<typeof prefs>) {
    setPrefs(saveSettings(patch));
    flash(t('Saved'));
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = name.trim().slice(0, 60);
    if (!n) { setError(t('Please enter a name.')); return; }
    setSavingName(true);
    try {
      const u = await api.updateMe({ displayName: n });
      if (user) setUser({ ...user, displayName: u.displayName });
      flash(t('Name saved'));
    } catch (err: any) {
      setError(err.message ?? t('Could not save your name. Try again.'));
    } finally {
      setSavingName(false);
    }
  }

  async function signOut() {
    await api.logout().catch(() => {});
    router.push('/login');
  }

  async function clearMeetings() {
    if (!window.confirm(t('Delete all meetings you created? Their links will stop working. This cannot be undone.'))) return;
    try {
      const { count } = await api.clearMyMeetings();
      flash(t('{n} meetings deleted', { n: count }));
    } catch (err: any) {
      flash(err.message ?? t('Could not delete your meetings'));
    }
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleteErr(null);
    if (!deletePw) { setDeleteErr(t('Enter your password to confirm.')); return; }
    setDeleting(true);
    try {
      await api.deleteMe({ password: deletePw });
      router.replace('/');
    } catch (err: any) {
      setDeleteErr(err.message ?? t('Could not delete your account. Try again.'));
      setDeleting(false);
    }
  }

  if (loading) return <AppShell><p className="text-ink/50">{t('Loading...')}</p></AppShell>;

  const initial = (user?.displayName ?? '?').trim().charAt(0).toUpperCase();
  const current = NAV.flatMap((g) => g.items).find((i) => i.id === tab)!;

  return (
    <AppShell name={user?.displayName}>
      <div className="text-left bg-white rounded-[2rem] shadow-xl shadow-ink/5 ring-1 ring-ink/5 overflow-hidden">
        {/* Top bar: who is signed in, and sign out */}
        <div className="flex items-center gap-3 px-5 sm:px-8 py-4 border-b border-ink/5">
          <span className="w-10 h-10 rounded-full bg-brand text-ink font-extrabold grid place-items-center shrink-0">{initial}</span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight truncate">{user?.displayName}</p>
            <p className="text-xs text-ink/50 truncate">{user?.email}</p>
          </div>
          <button onClick={signOut} title={t('Sign out')} aria-label={t('Sign out')}
            className="w-10 h-10 rounded-full bg-sand hover:bg-ink/10 grid place-items-center shrink-0">
            <Icon name="logout" className="w-4 h-4" />
          </button>
        </div>

        <div className="md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
          {/* Section menu: a column on computers, a scrolling row of chips on phones */}
          <nav aria-label={t('Settings sections')} className="md:border-r md:border-ink/5 md:py-7 md:px-5">
            <h1 className="hidden md:block text-3xl font-extrabold tracking-tight mb-6">{t('Settings')}</h1>
            <div className="md:hidden flex gap-2 overflow-x-auto px-5 py-3 border-b border-ink/5 [scrollbar-width:none]">
              {NAV.flatMap((g) => g.items).map((i) => (
                <button key={i.id} onClick={() => openTab(i.id)} aria-current={tab === i.id ? 'page' : undefined}
                  className={`shrink-0 h-9 px-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 ${tab === i.id ? 'bg-ink text-white' : 'bg-sand text-ink/70'}`}>
                  <Icon name={i.icon} className="w-3.5 h-3.5" /> {t(i.label)}
                </button>
              ))}
            </div>
            <div className="hidden md:block space-y-6">
              {NAV.map((g) => (
                <div key={g.group}>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/40 pb-2 mb-1.5 border-b border-ink/5">{t(g.group)}</p>
                  <ul className="space-y-0.5">
                    {g.items.map((i) => (
                      <li key={i.id}>
                        <button onClick={() => openTab(i.id)} aria-current={tab === i.id ? 'page' : undefined}
                          className={`w-full text-left h-10 px-3 rounded-xl text-sm inline-flex items-center gap-2.5 transition ${tab === i.id ? 'bg-sand font-bold text-ink' : 'font-medium text-ink/65 hover:bg-sand/60 hover:text-ink'}`}>
                          <Icon name={i.icon} className="w-4 h-4" /> {t(i.label)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>

          <section aria-label={t(current.label)} className="px-5 sm:px-8 md:px-10 py-7 md:py-9 min-h-[30rem]">
            <div className="max-w-2xl">
              {tab === 'profile' && (
                <>
                  <SectionHead title={t('Profile')} text={t('This is the name other people see in meetings.')} />
                  <form onSubmit={saveName} className="space-y-4">
                    <label className="block">
                      <span className="text-sm font-semibold">{t('Your name')}</span>
                      <input className="input mt-1.5" value={name} maxLength={60}
                        onChange={(e) => setName(e.target.value)} autoComplete="name" />
                    </label>
                    <label className="block">
                      <span className="text-sm font-semibold">{t('Email')}</span>
                      <input className="input mt-1.5 opacity-60" value={user?.email ?? ''} disabled />
                    </label>
                    {error && <p role="alert" className="text-danger text-sm bg-danger/10 rounded-2xl px-4 py-2.5">{error}</p>}
                    <button className="btn-accent w-full sm:w-auto mt-2" disabled={savingName || name.trim() === user?.displayName}>
                      {savingName ? t('Saving...') : t('Save name')}
                    </button>
                  </form>
                </>
              )}

              {tab === 'room' && (
                <>
                  <SectionHead title={t('Personal room')}
                    text={t('One permanent link that always opens your meeting. Put it on your email signature or WhatsApp status.')} />
                  {room && (
                    <>
                      <GroupLabel>{t('Your link')}</GroupLabel>
                      <div className="rounded-2xl border border-brand/25 bg-brand/10 p-2 pl-4 flex items-center gap-2">
                        <Icon name="link" className="w-4 h-4 text-brand-dark shrink-0" />
                        <span className="text-sm font-mono truncate flex-1">{roomLink(room)}</span>
                        <button type="button" onClick={copyRoom} className="h-9 px-3.5 rounded-full bg-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-sm">
                          <Icon name={roomCopied ? 'check' : 'copy'} className="w-3.5 h-3.5" /> {roomCopied ? t('Copied') : t('Copy')}
                        </button>
                      </div>
                    </>
                  )}
                  <GroupLabel>{room ? t('Change your room code') : t('Choose your room code')}</GroupLabel>
                  <form onSubmit={saveRoom} className="space-y-2">
                    <input aria-label={room ? t('Change your room code') : t('Choose your room code')}
                      className="input font-mono uppercase tracking-widest" value={roomDraft} maxLength={12}
                      onChange={(e) => setRoomDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
                    <p className="text-xs text-ink/50">{t('4 to 12 letters or numbers. Changing it stops the old link working.')}</p>
                    {roomErr && <p role="alert" className="text-danger text-sm">{roomErr}</p>}
                    <button className="btn-accent w-full sm:w-auto !mt-5" disabled={roomBusy || roomDraft === room}>
                      {roomBusy ? t('Saving...') : room ? t('Save new code') : t('Create my room')}
                    </button>
                  </form>
                </>
              )}

              {tab === 'meetings' && (
                <>
                  <SectionHead title={t('Meetings')} text={t('Changes are saved straight away on this device.')} />
                  <GroupLabel>{t('Data use')}</GroupLabel>
                  <div className="space-y-2.5">
                    <Row icon="signal" on={prefs.lowData} title={t('Join in low-data mode')}
                      text={t('Audio only, so a call uses far less data. You can still change it in the lobby.')}
                      control={<Toggle on={prefs.lowData} onChange={(v) => change({ lowData: v })} label={t('Join in low-data mode')} />} />
                    <Row icon="signal" on={prefs.autoAudio} title={t('Save data on weak connections')}
                      text={t('Switch to audio only automatically when your connection gets weak. You can turn video back on any time.')}
                      control={<Toggle on={prefs.autoAudio} onChange={(v) => change({ autoAudio: v })} label={t('Save data on weak connections')} />} />
                  </div>

                  <GroupLabel>{t('Sounds')}</GroupLabel>
                  <Row icon="volume" on={prefs.sounds} title={t('Notification sounds')}
                    text={t('A chime when people join, leave, send a message or knock to enter.')}
                    control={<Toggle on={prefs.sounds} onChange={(v) => change({ sounds: v })} label={t('Notification sounds')} />}>
                    {prefs.sounds && (
                      <button type="button" onClick={() => sounds.message()} className="mt-1.5 text-xs font-semibold underline">
                        {t('Play a test sound')}
                      </button>
                    )}
                  </Row>

                  <GroupLabel>{t('Camera and microphone')}</GroupLabel>
                  <Row icon="micOff" title={t('Microphone and camera')}
                    text={t('They always start off. You turn them on when you are ready.')} />
                </>
              )}

              {tab === 'appearance' && (
                <>
                  <SectionHead title={t('Appearance')} text={t('Choose how Brigether looks on this device. The meeting screen always stays dark.')} />
                  <GroupLabel>{t('Theme')}</GroupLabel>
                  <div role="radiogroup" aria-label={t('Theme')} className="grid gap-3 sm:grid-cols-3">
                    {([['light', t('Light'), t('Bright and clear')], ['dark', t('Dark'), t('Easy on the eyes at night')], ['system', t('Same as device'), t('Follows your phone or computer')]] as const).map(([id, label, hint]) => {
                      const on = theme === id;
                      return (
                        <button key={id} type="button" role="radio" aria-checked={on} onClick={() => { setTheme(id); flash(t('Saved')); }}
                          className={`text-left rounded-2xl border p-2.5 transition ${on ? 'bg-brand/10 border-brand/40 ring-2 ring-brand/30' : 'bg-white border-ink/10 hover:border-ink/30'}`}>
                          <ThemePreview mode={id} />
                          <span className="flex items-center gap-2 mt-2.5 px-1">
                            <span className={`w-4 h-4 rounded-full border-2 grid place-items-center shrink-0 ${on ? 'border-brand' : 'border-ink/25'}`}>
                              {on && <span className="w-2 h-2 rounded-full bg-brand" />}
                            </span>
                            <span className="font-semibold text-sm">{label}</span>
                          </span>
                          <span className="block text-xs text-ink/55 px-1 mt-0.5 pl-7">{hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {tab === 'language' && (
                <>
                  <SectionHead title={`${t('Language')} / Chilankhulo`} text={t('Changes the words in Brigether on this device.')} />
                  <LanguageSwitch big />
                </>
              )}

              {tab === 'privacy' && (
                <>
                  <SectionHead title={t('Privacy')} />
                  <div className="space-y-2.5">
                    <Row icon="lock" title={t('Encrypted calls')}
                      text={t('Calls and chat are encrypted between your device and the meeting server. They are not end-to-end encrypted.')} />
                    <Row icon="record" title={t('Recording')}
                      text={t('Brigether does not record meetings. A host can record on their own computer, and everyone sees REC.')} />
                    <Row icon="door" title={t('Who gets in')}
                      text={t('The host decides who is let in, and can mute or remove people.')} />
                  </div>
                  <p className="text-sm mt-6">
                    <Link href="/privacy" className="font-semibold underline">{t('Privacy Policy')}</Link>
                    <span className="mx-2 text-ink/30">·</span>
                    <Link href="/terms" className="font-semibold underline">{t('Terms of Use')}</Link>
                  </p>
                </>
              )}

              {tab === 'account' && (
                <>
                  <SectionHead title={t('Account and data')}
                    text={t('Your account and meetings are stored securely on our servers, so they follow you to any device you sign in on.')} />
                  <GroupLabel>{t('This device')}</GroupLabel>
                  <Row icon="logout" title={t('Sign out')} text={t('Sign out of Brigether on this device.')}
                    control={<button onClick={signOut} className="h-9 px-4 rounded-full bg-sand hover:bg-ink/10 text-sm font-semibold shrink-0">{t('Sign out')}</button>} />

                  <GroupLabel>{t('Danger zone')}</GroupLabel>
                  <div className="space-y-2.5">
                    <Row icon="trash" title={t('Delete my meetings')} text={t('Delete every meeting you created. Their links stop working.')}
                      control={<button onClick={clearMeetings} className="h-9 px-4 rounded-full border border-danger/30 text-danger hover:bg-danger/5 text-sm font-semibold shrink-0">{t('Delete')}</button>} />
                    {!deleteOpen ? (
                      <Row icon="ban" title={t('Delete my account')} text={t('Remove your profile and everything in it for good.')}
                        control={<button onClick={() => setDeleteOpen(true)} className="h-9 px-4 rounded-full bg-danger text-white hover:brightness-110 text-sm font-semibold shrink-0">{t('Delete')}</button>} />
                    ) : (
                      <form onSubmit={deleteAccount} className="bg-danger/5 border border-danger/25 rounded-2xl p-4 space-y-3">
                        <p className="font-semibold text-danger">{t('Delete your account permanently?')}</p>
                        <p className="text-sm text-ink/70">
                          {t('This deletes your profile, every meeting you created, and any invitations sent to your email. It cannot be undone.')}
                        </p>
                        <label className="block">
                          <span className="text-sm font-semibold">{t('Enter your password to confirm')}</span>
                          <input type="password" className="input mt-1.5" value={deletePw} autoComplete="current-password"
                            onChange={(e) => setDeletePw(e.target.value)} autoFocus />
                        </label>
                        {deleteErr && <p role="alert" className="text-danger text-sm">{deleteErr}</p>}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <button className="h-11 px-5 rounded-full bg-danger text-white font-semibold disabled:opacity-50" disabled={deleting}>
                            {deleting ? t('Deleting...') : t('Delete my account')}
                          </button>
                          <button type="button" className="btn-secondary" onClick={() => { setDeleteOpen(false); setDeletePw(''); setDeleteErr(null); }}>
                            {t('Cancel')}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {note && (
        <div role="status" className="fixed bottom-24 sm:bottom-6 inset-x-0 flex justify-center z-40 px-4 pointer-events-none">
          <div className="bg-ink text-white font-semibold px-5 py-2.5 rounded-full shadow-2xl inline-flex items-center gap-2">
            <Icon name="check" className="w-4 h-4 text-brand" /> {note}
          </div>
        </div>
      )}
    </AppShell>
  );
}
