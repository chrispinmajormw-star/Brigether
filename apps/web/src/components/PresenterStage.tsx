'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { HandsBar } from './PresenterPanel';
import type { LivePeer } from '@/lib/useLive';
import { useT } from '@/lib/i18n';

type Slides = {
  index: number;
  count: number;
  unit: 'Photo' | 'Page';
  prev: () => void;
  next: () => void;
  canScroll: boolean;
  scroll: (dir: 1 | -1) => void;
  fit: 'page' | 'width';
  toggleFit: () => void;
  showFit: boolean;
};

type Props = {
  track: any;
  label: string;
  peers: LivePeer[];
  raised: string[];
  slides?: Slides | null;
  isHost: boolean;
  composerOpen: boolean;
  canFloat: boolean;
  floating: boolean;
  onFloat: () => void;
  onUnfloat: () => void;
  onShrink: () => void;
  onStop: () => void;
};

const stop = (e: React.PointerEvent) => e.stopPropagation();
const round = 'w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center shrink-0 text-white';
const pillBtn = 'w-9 h-9 rounded-full hover:bg-white/15 grid place-items-center disabled:opacity-35 shrink-0';

/* Your presentation, as big as the screen. Tap to hide the controls, swipe to turn pages. */
export function PresenterStage(p: Props) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const [ui, setUi] = useState(true);
  const [hint, setHint] = useState(true);
  const [fs, setFs] = useState(false);
  const [canFs, setCanFs] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !p.track) return;
    p.track.attach(v);
    return () => { try { p.track.detach(v); } catch {} };
  }, [p.track]);

  useEffect(() => {
    const t = setTimeout(() => setHint(false), 6000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    setCanFs(typeof document !== 'undefined' && !!document.documentElement.requestFullscreen);
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => {
      document.removeEventListener('fullscreenchange', on);
      try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch {}
    };
  }, []);

  function toggleFs() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch {}
  }

  function onPointerDown(e: React.PointerEvent) {
    down.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  }
  function onPointerUp(e: React.PointerEvent) {
    const d = down.current;
    down.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax < 12 && ay < 12 && Date.now() - d.t < 400) { setUi((u) => !u); return; }
    const s = p.slides;
    if (!s) return;
    if (ax > 60 && ax > ay * 1.5) {
      if (dx < 0) s.next(); else s.prev();
    } else if (ay > 60 && ay > ax * 1.5 && s.canScroll) {
      s.scroll(dy < 0 ? 1 : -1);
    }
  }

  const fade = ui ? '' : 'opacity-0 pointer-events-none';
  const s = p.slides;

  return (
    <div
      role="region"
      aria-label={t('Your presentation')}
      className="fixed inset-0 z-10 bg-black overflow-hidden select-none"
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-contain" />

      {/* top bar */}
      <div onPointerDown={stop} className={`absolute inset-x-0 top-0 transition-opacity ${fade}`}>
        <div className="flex items-center gap-2 px-3 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))] bg-gradient-to-b from-black/75 to-transparent">
          <span className="bg-brand text-ink text-xs sm:text-sm font-bold px-3 py-1.5 rounded-full truncate min-w-0 flex-1 sm:flex-none sm:max-w-md">
            {p.label}
          </span>
          <span className="hidden sm:inline-flex text-xs bg-white/15 text-white rounded-full px-2.5 py-1.5 shrink-0">
            {t('{n} watching', { n: p.peers.length })}
          </span>
          <span className="flex-1 hidden sm:block" />
          {canFs && (
            <button onClick={toggleFs} aria-label={fs ? t('Leave full screen') : t('Full screen')} title={fs ? t('Leave full screen') : t('Full screen')} className={round}>
              <Icon name={fs ? 'shrink' : 'expand'} className="w-4 h-4" />
            </button>
          )}
          {p.canFloat && (
            <button onClick={p.floating ? p.onUnfloat : p.onFloat} aria-label={p.floating ? t('Bring the floating panel back') : t('Float panel')}
              title={p.floating ? t('Bring the floating panel back') : t('Float panel')} className={round}>
              <Icon name="pip" className="w-4 h-4" />
            </button>
          )}
          <button onClick={p.onShrink} aria-label={t('Show people')} title={t('Show people')} className={round}>
            <Icon name="users" className="w-4 h-4" />
          </button>
          <button onClick={p.onStop} className="bg-danger text-white text-sm font-semibold px-3.5 h-9 rounded-full shrink-0">{t('Stop')}</button>
        </div>
      </div>

      {/* raised hands stay visible even when the controls are hidden */}
      {p.raised.length > 0 && (
        <div onPointerDown={stop}
          className={`absolute left-3 right-3 ${p.isHost ? 'top-[6.75rem]' : 'top-16'} bg-black/60 backdrop-blur rounded-2xl p-2 text-white`}>
          <HandsBar names={p.raised} />
        </div>
      )}

      {/* page buttons on the screen edges */}
      {s && (
        <>
          <button onPointerDown={stop} onClick={s.prev} disabled={s.index <= 0} aria-label={s.unit === 'Photo' ? t('Previous photo') : t('Previous page')}
            className={`absolute left-2 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/55 hover:bg-black/75 text-white grid place-items-center disabled:opacity-30 transition-opacity ${fade}`}>
            <Icon name="chevronLeft" />
          </button>
          <button onPointerDown={stop} onClick={s.next} disabled={s.index >= s.count - 1} aria-label={s.unit === 'Photo' ? t('Next photo') : t('Next page')}
            className={`absolute right-2 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/55 hover:bg-black/75 text-white grid place-items-center disabled:opacity-30 transition-opacity ${fade}`}>
            <Icon name="chevronRight" />
          </button>
        </>
      )}

      {/* page bar above the meeting bar */}
      {s && !p.composerOpen && (
        <div className={`absolute inset-x-0 bottom-[5.25rem] sm:bottom-[6.75rem] flex justify-center px-3 pointer-events-none transition-opacity ${ui ? '' : 'opacity-0'}`}>
          <div onPointerDown={stop}
            className={`${ui ? 'pointer-events-auto' : 'pointer-events-none'} flex items-center gap-1 bg-black/65 backdrop-blur rounded-full p-1 text-white`}>
            <span className="text-sm font-semibold tabular-nums px-3">{t(s.unit)} {s.index + 1} / {s.count}</span>
            {s.showFit && (
              <>
                <button onClick={() => s.scroll(-1)} disabled={!s.canScroll} aria-label={t('Scroll up')} className={pillBtn}>
                  <Icon name="chevronRight" className="w-5 h-5 -rotate-90" />
                </button>
                <button onClick={() => s.scroll(1)} disabled={!s.canScroll} aria-label={t('Scroll down')} className={pillBtn}>
                  <Icon name="chevronRight" className="w-5 h-5 rotate-90" />
                </button>
                <button onClick={s.toggleFit} className="h-9 px-3 rounded-full hover:bg-white/15 text-sm font-semibold">
                  {s.fit === 'width' ? t('Whole page') : t('Fit width')}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {hint && (
        <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center pointer-events-none px-6">
          <span className="inline-block bg-black/70 text-white text-sm rounded-full px-4 py-2">
            {s ? t('Swipe to turn pages · Tap to hide the controls') : t('Tap to hide or show the controls')}
          </span>
        </p>
      )}
    </div>
  );
}
