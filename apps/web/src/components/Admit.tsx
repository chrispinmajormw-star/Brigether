'use client';
import { Icon, Logo } from './Icons';
import { Backdrop } from './Centered';
import type { Knocker } from '@/lib/useCall';
import { useT } from '@/lib/i18n';

export function WaitingScreen({
  status, code, name, onLeave,
}: { status: string; code: string; name: string; onLeave: () => void }) {
  const t = useT();
  let view = { icon: 'plug', title: 'Connecting...', text: 'Just a moment.', pulse: true };
  if (status === 'waiting') {
    view = { icon: 'door', title: 'Waiting for the host to let you in', text: 'The host has been told you are here. Please stay on this page.', pulse: true };
  } else if (status === 'nohost') {
    view = { icon: 'clock', title: 'Waiting for the host to arrive', text: 'The host has not opened this meeting yet. Stay on this page. We keep trying, and you will be let in once the host admits you.', pulse: true };
  } else if (status === 'denied') {
    view = { icon: 'ban', title: 'The host did not let you in', text: 'You can go back and ask the host for a new invite.', pulse: false };
  } else if (status === 'removed') {
    view = { icon: 'ban', title: 'The host removed you from this meeting', text: 'You can go back to the home page. If this was a mistake, ask the host for a new invite.', pulse: false };
  } else if (status === 'ended') {
    view = { icon: 'door', title: 'The host ended the meeting', text: 'Thanks for joining. You can go back to the home page now.', pulse: false };
  } else if (status === 'error') {
    view = { icon: 'alert', title: 'Could not reach the meeting service', text: 'Check your internet connection and reload the page.', pulse: false };
  }
  const finished = status === 'denied' || status === 'removed' || status === 'ended';

  return (
    <main id="main" className="relative min-h-[100dvh] bg-ink text-white grid place-items-center px-4 py-8">
      <Backdrop dark />
      <div className="relative z-10 w-full max-w-md text-center" role="status" aria-live="polite">
        <div className="flex justify-center mb-8"><Logo text light size="w-10 h-10" /></div>
        <div className={`w-24 h-24 rounded-full bg-white/10 grid place-items-center mx-auto ${view.pulse ? 'motion-safe:animate-pulse' : ''}`}>
          <Icon name={view.icon} className="w-10 h-10 text-brand" />
        </div>
        <h1 className="text-2xl font-extrabold mt-6">{t(view.title)}</h1>
        <p className="text-white/60 mt-3 text-sm leading-relaxed">{t(view.text)}</p>
        <p className="text-white/40 text-xs mt-6">
          {t('Joining as')} <span className="text-white/70 font-semibold">{name}</span> · {t('code')}{' '}
          <span className="font-mono tracking-widest text-white/70">{code}</span>
        </p>
        <button onClick={onLeave} className="mt-8 px-6 h-12 rounded-full bg-white/10 hover:bg-white/20 font-semibold">
          {finished ? t('Back to home') : t('Cancel')}
        </button>
      </div>
    </main>
  );
}

export function AdmitPanel({
  knockers, autoAdmit, onToggleAuto, onAdmit, onDeny, onAdmitAll, onMuteAll,
}: {
  knockers: Knocker[];
  autoAdmit: boolean;
  onToggleAuto: () => void;
  onAdmit: (id: string) => void;
  onDeny: (id: string) => void;
  onAdmitAll: () => void;
  onMuteAll?: () => void;
}) {
  const t = useT();
  return (
    <div className="relative z-20 px-3 mt-2 flex flex-col items-center gap-2">
      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={onToggleAuto} aria-pressed={!autoAdmit}
          className="text-xs bg-white/10 hover:bg-white/20 rounded-full px-3 py-1.5 font-medium inline-flex items-center gap-1.5">
          <Icon name="door" className="w-3.5 h-3.5" />
          {t('Waiting room:')} <strong>{autoAdmit ? t('Off') : t('On')}</strong>
          <span className="underline ml-0.5">{autoAdmit ? t('Turn on') : t('Turn off')}</span>
        </button>
        {onMuteAll && (
          <button onClick={onMuteAll}
            className="text-xs bg-white/10 hover:bg-white/20 rounded-full px-3 py-1.5 font-medium inline-flex items-center gap-1.5">
            <Icon name="micOff" className="w-3.5 h-3.5" /> {t('Mute everyone')}
          </button>
        )}
      </div>

      {knockers.length > 0 && (
        <section aria-label={t('People waiting')} className="bg-white text-ink rounded-3xl shadow-2xl w-full max-w-md p-3">
          <div className="flex items-center justify-between px-1 mb-2">
            <h2 className="font-bold text-sm">{t('{n} waiting to join', { n: knockers.length })}</h2>
            {knockers.length > 1 && (
              <button onClick={onAdmitAll} className="text-sm font-semibold underline">{t('Admit all')}</button>
            )}
          </div>
          <ul className="space-y-2 max-h-52 overflow-y-auto">
            {knockers.map((k) => (
              <li key={k.id} className="flex items-center gap-2 bg-sand rounded-2xl p-2 pl-3">
                <span className="w-9 h-9 rounded-full bg-ink text-white font-bold grid place-items-center shrink-0">
                  {k.name.charAt(0).toUpperCase()}
                </span>
                <span className="font-semibold truncate flex-1">{k.name}</span>
                <button onClick={() => onDeny(k.id)} className="h-9 px-3 rounded-full bg-white text-sm font-semibold hover:bg-ink/10">{t('Deny')}</button>
                <button onClick={() => onAdmit(k.id)} className="h-9 px-4 rounded-full bg-brand text-ink text-sm font-bold hover:bg-brand-dark hover:text-white">{t('Admit')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
