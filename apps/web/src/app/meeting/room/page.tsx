'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Icon, Logo } from '@/components/Icons';
import { Backdrop } from '@/components/Centered';
import { EmojiPicker } from '@/components/EmojiPicker';
import { WaitingScreen, AdmitPanel } from '@/components/Admit';
import { useCall } from '@/lib/useCall';
import type { Participant } from '@/lib/useCall';
import { sounds } from '@/lib/sounds';

const QUICK = ['👍', '👏', '❤️', '😂', '🎉', '🙏'];
type Floater = { id: string; emoji: string; who: string; left: number };

const SURFACE: Record<string, string> = {
  monitor: 'your entire screen',
  window: 'a window',
  browser: 'a browser tab',
};

function MediaView({
  stream, show = true, muted = false, contain = false, mirror = false,
}: { stream: MediaStream | null; show?: boolean; muted?: boolean; contain?: boolean; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = stream;
    if (stream) v.play().catch(() => {});
  }, [stream]);
  return (
    <video ref={ref} autoPlay playsInline muted={muted}
      className={`w-full h-full ${contain ? 'object-contain' : 'object-cover'} ${mirror ? '-scale-x-100' : ''} ${show ? '' : 'hidden'}`} />
  );
}

function HandBadge({ small }: { small: boolean }) {
  return (
    <span role="img" aria-label="Hand raised"
      className={`absolute top-2 right-2 bg-brand text-ink rounded-full grid place-items-center shadow-lg motion-safe:animate-bounce ${small ? 'w-7 h-7' : 'w-10 h-10'}`}>
      <Icon name="hand" className={small ? 'w-4 h-4' : 'w-5 h-5'} />
    </span>
  );
}

function HostChip() {
  return <span className="bg-brand text-ink text-[10px] font-bold px-1.5 py-0.5 rounded-full">Host</span>;
}

function RoomInner() {
  const search = useSearchParams();
  const code = (search.get('code') ?? '').toUpperCase();
  const router = useRouter();

  const [info, setInfo] = useState<any>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [mediaDone, setMediaDone] = useState(false);
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [surface, setSurface] = useState('');
  const [canShare, setCanShare] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState('');
  const [reactOpen, setReactOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [handUp, setHandUp] = useState(false);
  const [autoAdmit, setAutoAdmit] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef(true);
  const chatRef = useRef(false);
  const toastTimer = useRef<any>(null);
  const mediaStarted = useRef(false);
  const everIn = useRef(false);
  soundRef.current = soundOn;
  chatRef.current = chatOpen;

  function showToast(text: string) {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }

  function pushFloater(emoji: string, who: string) {
    const id = Math.random().toString(36).slice(2);
    const left = 8 + Math.random() * 80;
    setFloaters((f) => f.slice(-14).concat([{ id, emoji, who, left }]));
    setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 3200);
  }

  const {
    peers, messages, status, knockers,
    sendChat, sendReaction, shareScreen, setMedia, setHand: sendHand,
    admit, deny, admitAll, setAutoAdmit: applyAuto,
  } = useCall(
    code, info?.displayName ?? null, !!info, mediaDone, stream, !!info?.isHost,
    {
      onJoin: (n) => { showToast(`${n} joined`); if (soundRef.current) sounds.join(); },
      onLeave: (n) => { showToast(`${n} left`); if (soundRef.current) sounds.leave(); },
      onKnock: (n) => { showToast(`${n} is waiting to join`); if (soundRef.current) sounds.knock(); },
      onHand: (n, on) => {
        if (on) { showToast(`${n} raised a hand`); if (soundRef.current) sounds.message(); }
      },
      onReaction: (n, emoji) => { pushFloater(emoji, n); },
      onChat: () => {
        if (!chatRef.current) setUnread((n) => n + 1);
        if (soundRef.current) sounds.message();
      },
      onPresent: (n, on) => {
        showToast(on ? `${n} started presenting` : `${n} stopped presenting`);
        if (on) setChatOpen(true);
        if (soundRef.current) sounds.message();
      },
    },
  );

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia);
  }, []);

  useEffect(() => {
    const raw = sessionStorage.getItem(`brigether:join:${code}`);
    if (!raw) { router.replace(`/meeting/lobby?code=${code}`); return; }
    setInfo(JSON.parse(raw));
  }, [code, router]);

  /* The host starts the camera at once. Guests start it only after they are let in. */
  useEffect(() => {
    if (!info || mediaStarted.current) return;
    if (!(info.isHost || status === 'admitted' || status === 'connected')) return;
    mediaStarted.current = true;
    const wantVideo = !info.lowBandwidth;
    setCamOn(wantVideo && !!info.cam); setMicOn(!!info.mic);
    navigator.mediaDevices
      .getUserMedia({ audio: true, video: wantVideo })
      .then((s) => { s.getAudioTracks().forEach((tk) => (tk.enabled = !!info.mic)); s.getVideoTracks().forEach((tk) => (tk.enabled = wantVideo && !!info.cam)); setStream(s); })
      .catch(() => { setCamOn(false); setMicOn(false); })
      .finally(() => setMediaDone(true));
  }, [info, status]);

  useEffect(() => { if (mediaDone) setMedia(micOn, camOn); }, [mediaDone]); // eslint-disable-line

  const presenterPeer = peers.find((p) => p.presenting);
  const presenting = !!screen || !!presenterPeer;

  useEffect(() => () => { stream?.getTracks().forEach((tk) => tk.stop()); }, [stream]);
  useEffect(() => () => { screenStreamRef.current?.getTracks().forEach((tk) => tk.stop()); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, chatOpen]);
  useEffect(() => { if (chatOpen) setUnread(0); }, [chatOpen]);
  useEffect(() => { if (info && info.isHost && soundRef.current) sounds.join(); }, [info]);

  function toggleMic() {
    const next = !micOn;
    stream?.getAudioTracks().forEach((tk) => (tk.enabled = next));
    setMicOn(next);
    setMedia(next, camOn);
  }
  function toggleCam() {
    const next = !camOn;
    stream?.getVideoTracks().forEach((tk) => (tk.enabled = next));
    setCamOn(next);
    setMedia(micOn, next);
  }
  function toggleHand() {
    const next = !handUp;
    setHandUp(next);
    sendHand(next);
  }
  function toggleAuto() {
    const next = !autoAdmit;
    setAutoAdmit(next);
    applyAuto(next);
  }

  async function startShare() {
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: info?.lowBandwidth ? 8 : 15 } },
        audio: false,
      });
      const track = s.getVideoTracks()[0];
      setSurface(String((track.getSettings() as any).displaySurface ?? ''));
      track.onended = () => stopShare();
      screenStreamRef.current = s;
      setScreen(s);
      shareScreen(s);
      setChatOpen(true);
      if (soundRef.current) sounds.join();
    } catch {
      /* the person closed the picker */
    }
  }
  function stopShare() {
    screenStreamRef.current?.getTracks().forEach((tk) => tk.stop());
    screenStreamRef.current = null;
    setScreen(null);
    setSurface('');
    shareScreen(null);
  }
  function goFullscreen() {
    stageRef.current?.requestFullscreen?.();
  }
  function leave() {
    stopShare();
    stream?.getTracks().forEach((tk) => tk.stop());
    router.push('/');
  }
  async function copyInvite() {
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    const link = `${window.location.origin}${base}/meeting/lobby/?code=${code}`;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  }
  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    sendChat(text);
    setDraft('');
  }

  if (!info) return <main id="main" className="min-h-[100dvh] bg-ink grid place-items-center text-white/60">Joining…</main>;

  if (status === 'admitted' || status === 'connected') everIn.current = true;
  if (!info.isHost && !everIn.current) {
    return <WaitingScreen status={status} code={code} name={info.displayName} onLeave={() => router.push('/')} />;
  }

  const initial = info.displayName.charAt(0).toUpperCase();
  const ctrl = 'w-11 h-11 sm:w-12 sm:h-12 rounded-full grid place-items-center transition relative';
  const count = peers.length + 1;
  const alone = peers.length === 0;
  const selfShowsVideo = camOn && !!stream && stream.getVideoTracks().length > 0;

  const selfTile = (compact: boolean) => (
    <div className={`relative overflow-hidden bg-white/5 ring-1 ring-white/10 grid place-items-center aspect-video ${compact ? 'rounded-2xl' : 'rounded-[2rem]'} ${!compact && alone ? 'max-h-[62vh] w-full max-w-4xl' : ''}`}>
      <MediaView stream={stream} show={selfShowsVideo} muted mirror />
      {!selfShowsVideo && (
        <div className={`absolute rounded-full bg-brand text-ink font-extrabold grid place-items-center ${compact ? 'w-12 h-12 text-xl' : 'w-24 h-24 text-4xl'}`}>{initial}</div>
      )}
      {handUp && <HandBadge small={compact} />}
      <span className={`absolute bg-black/60 rounded-full inline-flex items-center gap-1.5 ${compact ? 'left-2 bottom-2 text-xs px-2.5 py-1' : 'left-4 bottom-4 text-sm px-3.5 py-1.5'}`}>
        {!micOn && <Icon name="micOff" className="w-3 h-3 text-red-400" />}
        {info.displayName} (You)
        {info.isHost && <HostChip />}
      </span>
    </div>
  );

  const peerTile = (p: Participant, i: number, compact: boolean) => {
    const showVid = p.camOn && !!p.cam && p.cam.getVideoTracks().length > 0;
    return (
      <div key={p.id} className={`relative aspect-video bg-white/5 ring-1 ring-white/10 grid place-items-center overflow-hidden ${compact ? 'rounded-2xl' : 'rounded-[2rem]'}`}>
        <MediaView stream={p.cam} show={showVid} />
        {!showVid && (
          <div className={`absolute rounded-full font-extrabold grid place-items-center text-ink ${i % 2 ? 'bg-white' : 'bg-emerald-400'} ${compact ? 'w-12 h-12 text-xl' : 'w-24 h-24 text-4xl'}`}>
            {p.name.charAt(0).toUpperCase()}
          </div>
        )}
        {p.hand && <HandBadge small={compact} />}
        <span className={`absolute bg-black/60 rounded-full inline-flex items-center gap-1.5 ${compact ? 'left-2 bottom-2 text-xs px-2.5 py-1' : 'left-4 bottom-4 text-sm px-3.5 py-1.5'}`}>
          {!p.micOn && <Icon name="micOff" className="w-3 h-3 text-red-400" />}
          {p.presenting && <Icon name="screen" className="w-3.5 h-3.5 text-brand" />}
          {p.name}
          {p.host && <HostChip />}
        </span>
      </div>
    );
  };

  const chatContent = (
    <>
      <div className="h-14 px-5 flex items-center justify-between border-b border-ink/10 shrink-0">
        <h2 className="font-bold">Chat</h2>
        <button onClick={() => setChatOpen(false)} aria-label="Close chat" className="p-2 rounded-full hover:bg-sand">
          <Icon name="x" className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0" aria-live="polite">
        {messages.length === 0 && <p className="text-sm text-ink/50 text-center mt-6">No messages yet. Say hello!</p>}
        {messages.map((m) => (
          <div key={m.id} className={m.me ? 'flex justify-end' : ''}>
            <div className={`max-w-[85%] px-4 py-2 rounded-2xl text-sm ${m.me ? 'bg-ink text-white' : 'bg-sand'}`}>
              {!m.me && <p className="text-xs font-semibold text-ink/50">{m.from}</p>}
              {m.text}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {emojiOpen && (
        <div className="border-t border-ink/10 shrink-0">
          <EmojiPicker onPick={(e) => setDraft((d) => d + e)} />
        </div>
      )}
      <form onSubmit={send} className="p-3 border-t border-ink/10 flex gap-2 shrink-0">
        <button type="button" onClick={() => setEmojiOpen(!emojiOpen)} aria-label="Emoji pack" aria-pressed={emojiOpen}
          className={`w-11 h-11 rounded-full grid place-items-center shrink-0 ${emojiOpen ? 'bg-ink/10' : 'bg-sand hover:bg-ink/10'}`}>
          <Icon name="smile" />
        </button>
        <input className="input !py-2.5" placeholder="Send a message" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="w-11 h-11 rounded-full bg-brand text-ink grid place-items-center shrink-0" aria-label="Send">
          <Icon name="send" className="w-4 h-4" />
        </button>
      </form>
    </>
  );

  const shareDisabled = !canShare || (!!presenterPeer && !screen);
  const shareTitle = !canShare
    ? 'Screen sharing is not supported on this device'
    : presenterPeer && !screen
    ? `${presenterPeer.name} is presenting`
    : screen ? 'Stop presenting' : 'Present your screen';

  return (
    <div className="relative min-h-[100dvh] bg-ink text-white flex flex-col">
      <Backdrop dark />

      <header className="relative z-10 flex justify-center pt-4 px-3">
        <div className="max-w-full bg-white/10 backdrop-blur rounded-full pl-3 pr-1.5 py-1.5 flex items-center gap-1.5 sm:gap-3 text-xs sm:text-sm">
          <span className="hidden sm:inline-flex"><Logo size="w-7 h-7" light /></span>
          <span className="font-mono tracking-[0.12em] sm:tracking-[0.25em] font-semibold">{code}</span>
          <span className="bg-white/10 px-2.5 py-1 rounded-full font-medium inline-flex items-center gap-1.5" aria-label={`${count} in the meeting`}>
            <Icon name="users" className="w-4 h-4" /> {count}
          </span>
          {presenting && <span className="text-xs bg-brand text-ink font-bold px-2.5 py-1 rounded-full">Presenting</span>}
          {info.lowBandwidth && <span className="hidden sm:inline text-xs bg-brand/25 text-brand px-2.5 py-1 rounded-full">Low-data</span>}
          <button onClick={() => setSoundOn(!soundOn)} aria-pressed={soundOn} aria-label={soundOn ? 'Mute notification sounds' : 'Turn on notification sounds'}
            className="bg-white/10 hover:bg-white/20 w-9 h-9 rounded-full grid place-items-center">
            <Icon name={soundOn ? 'bell' : 'bellOff'} className="w-4 h-4" />
          </button>
          <button onClick={copyInvite} className="bg-white/10 hover:bg-white/20 px-3 py-2 rounded-full inline-flex items-center gap-2 font-medium">
            <Icon name={copied ? 'check' : 'copy'} className="w-4 h-4" /> <span className="hidden sm:inline">{copied ? 'Copied' : 'Invite'}</span>
          </button>
        </div>
      </header>

      {info.isHost && (
        <AdmitPanel
          knockers={knockers}
          autoAdmit={autoAdmit}
          onToggleAuto={toggleAuto}
          onAdmit={admit}
          onDeny={deny}
          onAdmitAll={admitAll}
        />
      )}

      {status === 'connecting' && <p className="relative z-10 text-center text-xs text-white/60 mt-2" role="status">Connecting to the meeting…</p>}
      {status === 'error' && (
        <p className="relative z-10 text-center text-xs text-red-300 mt-2 px-4" role="alert">
          Could not reach the meeting service. Check your internet connection and reload the page.
        </p>
      )}

      {toast && (
        <div role="status" className="fixed top-20 inset-x-0 flex justify-center z-40 px-4 pointer-events-none">
          <div className="bg-brand text-ink font-bold px-5 py-2.5 rounded-full shadow-2xl">{toast}</div>
        </div>
      )}

      <main id="main" className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pt-4 pb-28 gap-5">
        {presenting ? (
          <div className="w-full max-w-7xl grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div ref={stageRef}
              className="relative bg-black rounded-[2rem] overflow-hidden ring-1 ring-white/10 aspect-video lg:aspect-auto lg:h-[calc(100vh-12rem)] grid place-items-center">
              {screen ? (
                <>
                  <MediaView stream={screen} muted contain />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="bg-brand text-ink text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-full">
                      You are presenting {SURFACE[surface] ?? 'your screen'}
                    </span>
                    <div className="flex gap-2">
                      <button onClick={goFullscreen} className="bg-white/15 hover:bg-white/25 text-sm px-3.5 py-1.5 rounded-full font-medium">Full screen</button>
                      <button onClick={stopShare} className="bg-danger hover:brightness-110 text-sm px-3.5 py-1.5 rounded-full font-semibold">Stop</button>
                    </div>
                  </div>
                  {surface === 'monitor' && (
                    <p className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/70 text-xs px-3 py-1.5 rounded-full text-white/80 whitespace-nowrap">
                      Tip: sharing this page's screen shows screens inside screens. Share another window or tab.
                    </p>
                  )}
                </>
              ) : presenterPeer?.screen ? (
                <>
                  <MediaView stream={presenterPeer.screen} muted contain />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="bg-brand text-ink text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-full">
                      {presenterPeer.name} is presenting
                    </span>
                    <button onClick={goFullscreen} className="bg-white/15 hover:bg-white/25 text-sm px-3.5 py-1.5 rounded-full font-medium">Full screen</button>
                  </div>
                </>
              ) : (
                <div className="text-center px-6">
                  <Icon name="screen" className="w-12 h-12 mx-auto mb-3 text-brand" />
                  <p className="text-xl font-bold">{presenterPeer?.name} is presenting</p>
                  <p className="text-sm text-white/55 mt-2">Loading their screen…</p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 min-h-0 lg:h-[calc(100vh-12rem)]">
              <div className="grid grid-cols-2 gap-2 overflow-y-auto shrink-0 max-h-56">
                {selfTile(true)}
                {peers.map((p, i) => peerTile(p, i, true))}
              </div>
              {chatOpen && (
                <aside aria-label="Chat" className="bg-white text-ink rounded-3xl flex flex-col flex-1 min-h-[18rem] lg:min-h-0 overflow-hidden">
                  {chatContent}
                </aside>
              )}
            </div>
          </div>
        ) : alone ? (
          <>
            {selfTile(false)}
            <p className="text-sm text-white/55 text-center">
              Waiting for others. Share the code <span className="font-mono tracking-widest text-white">{code}</span> to invite them.
            </p>
          </>
        ) : (
          <div className={`w-full max-w-5xl grid gap-4 ${count <= 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
            {selfTile(false)}
            {peers.map((p, i) => peerTile(p, i, false))}
          </div>
        )}
      </main>

      {chatOpen && !presenting && (
        <aside aria-label="Chat"
          className="fixed inset-x-0 top-0 h-[100dvh] sm:h-auto sm:inset-auto sm:right-5 sm:top-20 sm:bottom-28 sm:w-80 bg-white text-ink sm:rounded-3xl shadow-2xl flex flex-col z-30">
          {chatContent}
        </aside>
      )}

      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-20 bottom-24 z-30 overflow-hidden">
        {floaters.map((f) => (
          <div key={f.id} className="float-emoji absolute bottom-0 flex flex-col items-center" style={{ left: `${f.left}%` }}>
            <span className="text-5xl drop-shadow-lg">{f.emoji}</span>
            <span className="text-xs bg-black/60 px-2 py-0.5 rounded-full mt-1">{f.who}</span>
          </div>
        ))}
      </div>

      {reactOpen && (
        <div className="fixed bottom-20 sm:bottom-24 inset-x-0 flex justify-center z-30 px-3 pb-[env(safe-area-inset-bottom)]">
          <div role="group" aria-label="Reactions" className="bg-white text-ink rounded-3xl p-2 flex flex-col gap-1.5 shadow-2xl">
            <div className="flex gap-1 justify-center">
              {QUICK.map((e) => (
                <button key={e} onClick={() => { pushFloater(e, 'You'); sendReaction(e); }} aria-label={`React ${e}`}
                  className="w-10 h-10 rounded-full text-xl hover:bg-sand active:scale-90 transition">
                  {e}
                </button>
              ))}
            </div>
            <button onClick={toggleHand} aria-pressed={handUp}
              className={`w-full h-10 rounded-full font-semibold text-sm transition inline-flex items-center justify-center gap-2 ${handUp ? 'bg-brand' : 'bg-sand hover:bg-ink/10'}`}>
              <Icon name="hand" className="w-4 h-4" /> {handUp ? 'Lower hand' : 'Raise hand'}
            </button>
          </div>
        </div>
      )}

      <footer className="fixed bottom-3 sm:bottom-5 inset-x-0 flex justify-center z-20 px-3 pb-[env(safe-area-inset-bottom)]">
        <div className="bg-white text-ink rounded-full p-1.5 sm:p-2 flex items-center gap-1.5 sm:gap-2 shadow-2xl">
          <button onClick={toggleMic} aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'} aria-pressed={!micOn}
            className={`${ctrl} ${micOn ? 'bg-sand hover:bg-ink/10' : 'bg-danger text-white'}`}>
            <Icon name={micOn ? 'mic' : 'micOff'} />
          </button>
          <button onClick={toggleCam} aria-label={camOn ? 'Turn off camera' : 'Turn on camera'} aria-pressed={!camOn}
            className={`${ctrl} ${camOn ? 'bg-sand hover:bg-ink/10' : 'bg-danger text-white'}`}>
            <Icon name={camOn ? 'video' : 'videoOff'} />
          </button>
          <button onClick={() => (screen ? stopShare() : startShare())} disabled={shareDisabled}
            aria-label={shareTitle} title={shareTitle} aria-pressed={!!screen}
            className={`${ctrl} max-sm:hidden disabled:opacity-35 disabled:cursor-not-allowed ${screen ? 'bg-brand' : 'bg-sand hover:bg-ink/10'}`}>
            <Icon name="screen" />
          </button>
          <button onClick={() => setReactOpen(!reactOpen)} aria-label="Reactions and raise hand" aria-pressed={reactOpen}
            className={`${ctrl} ${reactOpen ? 'bg-brand' : 'bg-sand hover:bg-ink/10'}`}>
            <Icon name="smile" />
            {handUp && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-brand text-ink grid place-items-center" aria-hidden="true">
                <Icon name="hand" className="w-3 h-3" />
              </span>
            )}
          </button>
          <button onClick={() => setChatOpen(!chatOpen)} aria-label="Toggle chat" aria-pressed={chatOpen}
            className={`${ctrl} ${chatOpen ? 'bg-brand' : 'bg-sand hover:bg-ink/10'}`}>
            <Icon name="chat" />
            {unread > 0 && !chatOpen && (
              <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-xs font-bold grid place-items-center">{unread}</span>
            )}
          </button>
          <button onClick={leave} className="h-11 sm:h-12 px-4 sm:px-6 rounded-full bg-danger text-white font-semibold hover:brightness-110">Leave</button>
        </div>
      </footer>
    </div>
  );
}

export default function RoomPage() {
  return (
    <Suspense fallback={null}>
      <RoomInner />
    </Suspense>
  );
}