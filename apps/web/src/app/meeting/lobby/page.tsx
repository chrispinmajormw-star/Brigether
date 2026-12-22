'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { hostKeyFor, liveEnabled } from '@/lib/liveConfig';
import { getSettings } from '@/lib/settings';
import { Icon } from '@/components/Icons';
import { Centered } from '@/components/Centered';
import { useT } from '@/lib/i18n';

function LobbyInner() {
  const t = useT();
  const search = useSearchParams();
  const code = (search.get('code') ?? '').toUpperCase();
  const router = useRouter();

  const [meeting, setMeeting] = useState<any>(null);
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [serverHostKey, setServerHostKey] = useState('');
  const [joining, setJoining] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!code) { setError(t('No meeting code in the link.')); setAuthChecked(true); return; }
    let cancelled = false;
    (async () => {
      let m: any = null;
      try {
        m = await api.getMeeting(code);
        if (cancelled) return;
        setMeeting(m);
        setLowBandwidth(!!m.lowBandwidthDefault || getSettings().lowData);
      } catch (e: any) {
        if (!cancelled) setError(e.message);
      }
      try {
        const u = await api.me();
        if (cancelled) return;
        setSignedIn(true);
        setDisplayName(u.displayName || u.email.split('@')[0]);
        const owner = !!m && !!m.hostId && m.hostId === u.id;
        setIsHost(owner);
        if (owner) {
          try {
            const { hostKey } = await api.hostKey(code);
            if (!cancelled) setServerHostKey(hostKey);
          } catch {}
        }
      } catch {
        /* Not signed in: a guest. They type a display name below. */
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    })();
    return () => { cancelled = true; };
  }, [code]);

  async function startMedia(video: boolean) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video });
      streamRef.current?.getTracks().forEach((tk) => tk.stop());
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = video ? stream : null;
      setMicOn(true);
      setCamOn(video);
      setError(null);

      if (!audioCtxRef.current) {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / data.length;
          setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      }
    } catch {
      setError(t('Could not access your microphone or camera. Allow access in the browser address bar and try again.'));
    }
  }

  function stopMedia() {
    streamRef.current?.getTracks().forEach((tk) => tk.stop());
    streamRef.current = null;
    setMicOn(false);
    setCamOn(false);
  }

  useEffect(() => () => {
    stopMedia();
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    audioCtxRef.current?.close();
  }, []);

  const status: string = meeting?.status ?? '';
  const cancelled = status === 'cancelled';
  const ended = status === 'ended';
  const personal = !!meeting?.personal;
  // A personal room never really closes: guests can always wait for the host there.
  const blocked = cancelled || (ended && !isHost && !personal);
  const startsLater = meeting?.scheduledStart && new Date(meeting.scheduledStart).getTime() > Date.now() + 60 * 1000;

  async function joinNow() {
    const name = displayName.trim();
    if (blocked) return;
    if (!name) { setError(t('Please enter your name to join.')); return; }
    setJoining(true);
    try {
      if (isHost && ended) await api.reopenMeeting(code);
      const hostKey = serverHostKey || hostKeyFor(code);
      sessionStorage.setItem(
        `brigether:join:${code}`,
        JSON.stringify({
          displayName: name,
          lowBandwidth,
          isHost: isHost || !!hostKey,
          owner: isHost,
          hostKey,
          mic: micOn,
          cam: camOn && !lowBandwidth,
        }),
      );
      stopMedia();
      router.push(liveEnabled ? `/meeting/live?code=${code}` : `/meeting/room?code=${code}`);
    } catch (e: any) {
      setError(e.message);
      setJoining(false);
    }
  }

  return (
    <Centered width="max-w-2xl">
      <div className="text-center mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight">{meeting ? meeting.title : t('Ready to join?')}</h1>
        <p className="text-sm text-ink/50 mt-1 font-mono tracking-widest">{code}</p>
        {startsLater && !blocked && (
          <p className="text-sm text-ink/60 mt-2">
            {t('Scheduled for')}{' '}
            <span className="font-semibold">
              {new Date(meeting.scheduledStart).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </span>
          </p>
        )}
      </div>

      <div className="aspect-video bg-ink rounded-[2rem] overflow-hidden relative grid place-items-center shadow-xl shadow-ink/10">
        <video ref={videoRef} autoPlay muted playsInline className={`w-full h-full object-cover -scale-x-100 ${camOn ? '' : 'hidden'}`} />
        {!camOn && (
          <div className="text-center text-white/70">
            <div className="w-20 h-20 rounded-full bg-brand text-ink grid place-items-center mx-auto text-3xl font-extrabold">
              {displayName ? displayName.charAt(0).toUpperCase() : '?'}
            </div>
            <p className="mt-3 text-sm">{micOn ? t('Camera is off') : t('Turn on your mic and camera to preview')}</p>
          </div>
        )}
      </div>

      <div className="flex justify-center gap-3 mt-5">
        <button type="button" onClick={() => startMedia(camOn)} aria-label={t('Turn on microphone')} aria-pressed={micOn}
          className={`w-14 h-14 rounded-full grid place-items-center border border-ink/10 transition ${micOn ? 'bg-white' : 'bg-danger text-white'}`}>
          <Icon name={micOn ? 'mic' : 'micOff'} />
        </button>
        <button type="button" onClick={() => startMedia(!camOn)} aria-label={t('Turn camera on or off')} aria-pressed={camOn}
          className={`w-14 h-14 rounded-full grid place-items-center border border-ink/10 transition ${camOn ? 'bg-white' : 'bg-danger text-white'}`}>
          <Icon name={camOn ? 'video' : 'videoOff'} />
        </button>
      </div>

      {micOn && (
        <div className="mt-4 max-w-xs mx-auto h-1.5 bg-ink/10 rounded-full overflow-hidden" aria-label={t('Microphone level')}>
          <div className="h-1.5 bg-brand rounded-full transition-all" style={{ width: `${micLevel}%` }} />
        </div>
      )}

      <div className="mt-8 max-w-md mx-auto space-y-4">
        {error && <p role="alert" className="text-danger text-sm bg-danger/10 rounded-2xl px-4 py-2.5 text-center">{error}</p>}

        {cancelled && (
          <p role="status" className="text-sm bg-sand rounded-2xl px-4 py-3 text-center">
            <span className="font-semibold">{isHost ? t('This meeting was cancelled.') : t('This meeting was cancelled by the host.')}</span>
          </p>
        )}
        {ended && !isHost && !personal && (
          <p role="status" className="text-sm bg-sand rounded-2xl px-4 py-3 text-center">
            <span className="font-semibold">{t('This meeting has ended.')}</span> {t('Ask the host for a new invite if you still need to meet.')}
          </p>
        )}
        {ended && isHost && !personal && (
          <p role="status" className="text-sm bg-sand rounded-2xl px-4 py-3 text-center">
            {t('You ended this meeting. You can start it again with the same code.')}
          </p>
        )}

        {!authChecked ? (
          <p className="text-center text-sm text-ink/50">{t('Checking your account...')}</p>
        ) : signedIn ? (
          <p className="text-center text-sm">
            {t('Joining as')} <span className="font-bold">{displayName}</span>
            {isHost && <span className="ml-2 bg-brand text-ink text-[11px] font-bold px-2 py-0.5 rounded-full align-middle">{t('Host')}</span>}
          </p>
        ) : (
          <input className="input text-center" value={displayName} onChange={(e) => setDisplayName(e.target.value)}
            maxLength={60} placeholder={t('Your name')} aria-label={t('Your name')} autoFocus />
        )}

        <label className="flex items-center justify-center gap-3 text-sm cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-orange-600" checked={lowBandwidth} onChange={(e) => setLowBandwidth(e.target.checked)} />
          <span><span className="font-semibold">{t('Low-data mode')}</span> <span className="text-ink/50">· {t('audio only')}</span></span>
        </label>

        <button className="btn-accent w-full text-base py-4" onClick={joinNow} disabled={!authChecked || joining || blocked}>
          {joining ? t('Joining...') : blocked ? t('Unavailable') : isHost ? (ended ? t('Start again') : t('Start meeting')) : t('Join now')}
        </button>
      </div>
    </Centered>
  );
}

export default function LobbyPage() {
  return (
    <Suspense fallback={null}>
      <LobbyInner />
    </Suspense>
  );
}
