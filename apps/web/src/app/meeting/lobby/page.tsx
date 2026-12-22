'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { hostKeyFor, liveEnabled } from '@/lib/liveConfig';
import { getSettings } from '@/lib/settings';
import { Icon } from '@/components/Icons';
import { Centered } from '@/components/Centered';
import { GroupLabel, Panel, PanelHeader, Tile, Toggle } from '@/components/Panel';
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

  const when = startsLater && !blocked
    ? new Date(meeting.scheduledStart).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : null;
  const ctl = (on: boolean) => `w-12 h-12 rounded-full grid place-items-center transition ${on ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-danger text-white'}`;

  return (
    <Centered width="max-w-5xl">
      <Panel>
        <PanelHeader icon="video" eyebrow={isHost ? t('You are the host') : t('Ready to join?')}
          title={meeting ? meeting.title : t('Ready to join?')}
          subtitle={<><span className="font-mono tracking-widest">{code}</span>{when && <> · {t('Scheduled for')} <span className="font-semibold text-ink/75">{when}</span></>}</>} />

        <div className="grid gap-6 p-5 sm:p-8 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          {/* Camera preview with mic and camera buttons on top of it */}
          <div>
            <div className="aspect-video bg-ink rounded-3xl overflow-hidden relative grid place-items-center">
              <video ref={videoRef} autoPlay muted playsInline className={`w-full h-full object-cover -scale-x-100 ${camOn ? '' : 'hidden'}`} />
              {!camOn && (
                <div className="text-center text-white/70 px-4">
                  <div className="w-20 h-20 rounded-full bg-brand text-ink grid place-items-center mx-auto text-3xl font-extrabold">
                    {displayName ? displayName.charAt(0).toUpperCase() : '?'}
                  </div>
                  <p className="mt-3 text-sm">{micOn ? t('Camera is off') : t('Turn on your mic and camera to preview')}</p>
                </div>
              )}
              <div className="absolute bottom-3 inset-x-0 flex justify-center gap-2.5">
                <button type="button" onClick={() => startMedia(camOn)} aria-label={t('Turn on microphone')} aria-pressed={micOn} className={ctl(micOn)}>
                  <Icon name={micOn ? 'mic' : 'micOff'} />
                </button>
                <button type="button" onClick={() => startMedia(!camOn)} aria-label={t('Turn camera on or off')} aria-pressed={camOn} className={ctl(camOn)}>
                  <Icon name={camOn ? 'video' : 'videoOff'} />
                </button>
              </div>
            </div>
            {micOn ? (
              <div className="mt-3 flex items-center gap-2.5" aria-label={t('Microphone level')}>
                <Icon name="mic" className="w-4 h-4 text-ink/50" />
                <div className="flex-1 h-1.5 bg-ink/10 rounded-full overflow-hidden">
                  <div className="h-1.5 bg-brand rounded-full transition-all" style={{ width: `${micLevel}%` }} />
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-ink/50 text-center">{t('Your mic and camera stay off until you turn them on.')}</p>
            )}
          </div>

          {/* Who you are, options, and the join button */}
          <div className="space-y-5">
            {error && <p role="alert" className="text-danger text-sm bg-danger/10 rounded-2xl px-4 py-2.5">{error}</p>}
            {cancelled && (
              <p role="status" className="text-sm bg-sand rounded-2xl px-4 py-3 font-semibold">
                {isHost ? t('This meeting was cancelled.') : t('This meeting was cancelled by the host.')}
              </p>
            )}
            {ended && !isHost && !personal && (
              <p role="status" className="text-sm bg-sand rounded-2xl px-4 py-3">
                <span className="font-semibold">{t('This meeting has ended.')}</span> {t('Ask the host for a new invite if you still need to meet.')}
              </p>
            )}
            {ended && isHost && !personal && (
              <p role="status" className="text-sm bg-sand rounded-2xl px-4 py-3">
                {t('You ended this meeting. You can start it again with the same code.')}
              </p>
            )}

            <div>
              <GroupLabel>{t('You')}</GroupLabel>
              {!authChecked ? (
                <p className="text-sm text-ink/50">{t('Checking your account...')}</p>
              ) : signedIn ? (
                <Tile icon="user" title={displayName} text={isHost ? t('Host') : t('Joining as')} on={isHost} />
              ) : (
                <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={60} placeholder={t('Your name')} aria-label={t('Your name')} autoFocus />
              )}
            </div>

            <div>
              <GroupLabel>{t('Data use')}</GroupLabel>
              <Tile icon="signal" on={lowBandwidth} title={t('Low-data mode')} text={t('audio only')}
                right={<Toggle on={lowBandwidth} onChange={setLowBandwidth} label={t('Low-data mode')} />} />
            </div>

            <button className="btn-accent w-full text-base py-4" onClick={joinNow} disabled={!authChecked || joining || blocked}>
              <Icon name="video" className="w-5 h-5" />
              {joining ? t('Joining...') : blocked ? t('Unavailable') : isHost ? (ended ? t('Start again') : t('Start meeting')) : t('Join now')}
            </button>
            {!isHost && !blocked && authChecked && (
              <p className="text-xs text-ink/50 text-center">{t('The host will let you in.')}</p>
            )}
          </div>
        </div>
      </Panel>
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
