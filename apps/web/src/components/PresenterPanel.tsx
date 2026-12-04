'use client';
import { useEffect, useRef } from 'react';
import { Icon } from './Icons';
import { ChatBubbles } from './LiveChat';
import type { LivePeer } from '@/lib/useLive';
import type { ChatMsg } from '@/lib/useCall';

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

export function HandsBar({ names, className = '' }: { names: string[]; className?: string }) {
  if (names.length === 0) return null;
  return (
    <div role="status" className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <span className="inline-flex items-center gap-1 text-xs font-bold bg-brand text-ink rounded-full px-2.5 py-1">
        <Icon name="hand" className="w-3.5 h-3.5" /> {names.length} raised
      </span>
      {names.map((n, i) => (
        <span key={n + i} className="text-xs bg-white/10 rounded-full px-2.5 py-1">{n}</span>
      ))}
    </div>
  );
}

function PreviewVideo({ track }: { track: any }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || !track) return;
    track.attach(v);
    return () => { try { track.detach(v); } catch {} };
  }, [track]);
  return <video ref={ref} autoPlay playsInline muted className="w-full h-full object-contain" />;
}

function SlideControls({ slides }: { slides: Slides }) {
  const round = 'w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center disabled:opacity-40';
  return (
    <div className="bg-white/10 rounded-3xl p-1.5 space-y-1.5">
      <div className="flex items-center justify-center gap-3">
        <button onClick={slides.prev} disabled={slides.index <= 0} aria-label={`Previous ${slides.unit.toLowerCase()}`} className={round}>
          <Icon name="chevronLeft" />
        </button>
        <span className="text-sm font-semibold tabular-nums min-w-[6.5rem] text-center">
          {slides.unit} {slides.index + 1} / {slides.count}
        </span>
        <button onClick={slides.next} disabled={slides.index >= slides.count - 1} aria-label={`Next ${slides.unit.toLowerCase()}`} className={round}>
          <Icon name="chevronRight" />
        </button>
      </div>
      {slides.showFit && (
        <div className="flex items-center justify-center gap-2">
          <button onClick={() => slides.scroll(-1)} disabled={!slides.canScroll} aria-label="Scroll up" className={round}>
            <Icon name="chevronRight" className="w-5 h-5 -rotate-90" />
          </button>
          <button onClick={() => slides.scroll(1)} disabled={!slides.canScroll} aria-label="Scroll down" className={round}>
            <Icon name="chevronRight" className="w-5 h-5 rotate-90" />
          </button>
          <button onClick={slides.toggleFit}
            className="h-11 px-4 rounded-full bg-white/10 hover:bg-white/20 text-sm font-semibold">
            {slides.fit === 'width' ? 'Fit whole page' : 'Fit width'}
          </button>
        </div>
      )}
    </div>
  );
}

function AvatarTile({ name, hand, micOn }: { name: string; hand: boolean; micOn: boolean }) {
  return (
    <div className="relative bg-white/5 ring-1 ring-white/10 rounded-2xl p-3 flex flex-col items-center gap-1.5">
      {hand && (
        <span role="img" aria-label="Hand raised"
          className="absolute top-1.5 right-1.5 bg-brand text-ink rounded-full w-6 h-6 grid place-items-center motion-safe:animate-bounce">
          <Icon name="hand" className="w-3.5 h-3.5" />
        </span>
      )}
      <span className="w-10 h-10 rounded-full bg-emerald-400 text-ink font-extrabold grid place-items-center">
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="text-xs inline-flex items-center gap-1 max-w-full">
        {!micOn && <Icon name="micOff" className="w-3 h-3 text-red-400 shrink-0" />}
        <span className="truncate">{name}</span>
      </span>
    </div>
  );
}

export type PresenterPanelProps = {
  variant: 'page' | 'pip';
  sourceLabel: string;
  previewTrack?: any;
  raised: string[];
  peers: LivePeer[];
  messages: ChatMsg[];
  slides?: Slides | null;
  micOn: boolean;
  camOn: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onStop: () => void;
  canFloat?: boolean;
  floating?: boolean;
  onFloat?: () => void;
  onUnfloat?: () => void;
  tiles?: React.ReactNode;
};

export function PresenterPanel(p: PresenterPanelProps) {
  const ctl = 'w-11 h-11 rounded-full grid place-items-center transition';

  if (p.variant === 'pip') {
    return (
      <div className="min-h-screen bg-ink text-white p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold bg-brand text-ink rounded-full px-3 py-1.5 truncate">Presenting {p.sourceLabel}</p>
          <button onClick={p.onStop} className="text-xs font-semibold bg-danger rounded-full px-3 py-1.5 shrink-0">Stop</button>
        </div>

        <HandsBar names={p.raised} />
        {p.raised.length === 0 && <p className="text-xs text-white/40">No raised hands.</p>}

        {p.slides && <SlideControls slides={p.slides} />}

        <div className="grid grid-cols-2 gap-2 content-start flex-1 overflow-y-auto">
          {p.peers.length === 0 && <p className="col-span-2 text-xs text-white/50 text-center mt-4">No one else is here yet.</p>}
          {p.peers.map((x) => (
            <AvatarTile key={x.id} name={x.name} hand={x.hand} micOn={x.micOn} />
          ))}
        </div>

        <ChatBubbles messages={p.messages} className="flex flex-col items-start gap-1.5 min-h-[3rem]" />

        <div className="flex justify-center gap-2">
          <button onClick={p.onToggleMic} aria-label={p.micOn ? 'Mute microphone' : 'Unmute microphone'}
            className={`${ctl} ${p.micOn ? 'bg-white/10 hover:bg-white/20' : 'bg-danger'}`}>
            <Icon name={p.micOn ? 'mic' : 'micOff'} />
          </button>
          <button onClick={p.onToggleCam} aria-label={p.camOn ? 'Turn off camera' : 'Turn on camera'}
            className={`${ctl} ${p.camOn ? 'bg-white/10 hover:bg-white/20' : 'bg-danger'}`}>
            <Icon name={p.camOn ? 'video' : 'videoOff'} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="w-full max-w-3xl space-y-3 text-left" aria-label="Presenting">
      <div className="bg-brand text-ink rounded-3xl p-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-sm inline-flex items-center gap-2 min-w-0">
          <Icon name="screen" className="w-4 h-4 shrink-0" />
          <span className="truncate">You are presenting {p.sourceLabel}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {p.canFloat && !p.floating && p.onFloat && (
            <button onClick={p.onFloat} className="bg-ink text-white text-sm font-semibold px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5">
              <Icon name="pip" className="w-4 h-4" /> Float panel
            </button>
          )}
          {p.floating && p.onUnfloat && (
            <button onClick={p.onUnfloat} className="bg-ink text-white text-sm font-semibold px-3.5 py-1.5 rounded-full">Bring back</button>
          )}
          <button onClick={p.onStop} className="bg-danger text-white text-sm font-semibold px-3.5 py-1.5 rounded-full">Stop presenting</button>
        </div>
      </div>

      <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] sm:grid-cols-[14rem_minmax(0,1fr)] gap-3 items-start">
        <div className="relative aspect-video bg-black rounded-2xl overflow-hidden ring-1 ring-white/10">
          {p.previewTrack && <PreviewVideo track={p.previewTrack} />}
          <span className="absolute left-1.5 bottom-1.5 text-[10px] bg-black/60 rounded-full px-2 py-0.5">What they see</span>
        </div>
        <div className="space-y-2 min-w-0">
          <p className="text-xs text-white/60">
            {p.peers.length === 0 ? 'No one else is here yet.' : `${p.peers.length} ${p.peers.length === 1 ? 'person is' : 'people are'} watching`}
          </p>
          <HandsBar names={p.raised} />
          {p.raised.length === 0 && p.peers.length > 0 && <p className="text-xs text-white/40">No raised hands.</p>}
        </div>
      </div>

      {p.slides && <SlideControls slides={p.slides} />}

      {p.tiles ? <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{p.tiles}</div> : null}

      <p className="text-xs text-white/50">
        {p.canFloat
          ? 'Tip: press Float panel to keep the people, raised hands and chat on top of what you are presenting.'
          : 'Tip: to see your class while you present, put this window beside what you are showing.'}
      </p>
    </section>
  );
}