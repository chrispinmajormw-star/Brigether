'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { Icon, Logo } from '@/components/Icons';
import { Backdrop } from '@/components/Centered';
import { WaitingScreen, AdmitPanel } from '@/components/Admit';
import { ChatOverlay, ChatComposer, ChatHistory } from '@/components/LiveChat';
import { ShareStage } from '@/components/ShareStage';
import { PresenterPanel, HandsBar } from '@/components/PresenterPanel';
import { PresentMenu } from '@/components/PresentMenu';
import { PresenterStage } from '@/components/PresenterStage';
import { NotesPanel } from '@/components/NotesPanel';
import { PollPanel, PollPopup } from '@/components/PollPanel';
import { QAPanel } from '@/components/QAPanel';
import { AgendaPanel } from '@/components/AgendaPanel';
import { DataMeter } from '@/components/DataMeter';
import { CaptionsOverlay } from '@/components/CaptionsOverlay';
import { useCaptions } from '@/lib/captions';
import { getSettings, saveSettings } from '@/lib/settings';
import type { AgendaItem } from '@/lib/api';
import { ToolsMenu } from '@/components/ToolsMenu';
import { useMeetingTools } from '@/lib/meetingTools';
import { canRecord, startLocalRecording } from '@/lib/recorder';
import type { LocalRecording } from '@/lib/recorder';
import { api } from '@/lib/api';
import { useLive } from '@/lib/useLive';
import type { LivePeer } from '@/lib/useLive';
import { usePip } from '@/lib/usePip';
import { startSlides, startDocument, startRearCamera } from '@/lib/present';
import type { Deck, DeckState } from '@/lib/present';
import { sounds } from '@/lib/sounds';
import { useT } from '@/lib/i18n';
import type { Vars } from '@/lib/i18n';

const QUICK = ['👍', '👏', '❤️', '😂', '🎉', '🙏'];
type Floater = { id: string; emoji: string; who: string; left: number };

const SURFACE: Record<string, string> = {
  monitor: 'your entire screen',
  window: 'a window',
  browser: 'a browser tab',
};

function MediaView({
  track, show = true, contain = false, mirror = false,
}: { track: any; show?: boolean; contain?: boolean; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || !track) return;
    track.attach(v);
    return () => { try { track.detach(v); } catch {} };
  }, [track]);
  return (
    <video ref={ref} autoPlay playsInline muted
      className={`w-full h-full ${contain ? 'object-contain' : 'object-cover'} ${mirror ? '-scale-x-100' : ''} ${show ? '' : 'hidden'}`} />
  );
}

function HandBadge({ small }: { small: boolean }) {
  return (
    <span role="img" aria-label={useT()('Hand raised')}
      className={`absolute top-2 right-2 bg-brand text-ink rounded-full grid place-items-center shadow-lg motion-safe:animate-bounce ${small ? 'w-7 h-7' : 'w-10 h-10'}`}>
      <Icon name="hand" className={small ? 'w-4 h-4' : 'w-5 h-5'} />
    </span>
  );
}

function HostChip() {
  const t = useT();
  return <span className="bg-brand text-ink text-[10px] font-bold px-1.5 py-0.5 rounded-full">{t('Host')}</span>;
}

function LiveInner() {
  const t = useT();
  const search = useSearchParams();
  const code = (search.get('code') ?? '').toUpperCase();
  const router = useRouter();

  const [info, setInfo] = useState<any>(null);
  const [canShare, setCanShare] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [presentOpen, setPresentOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [handUp, setHandUp] = useState(false);
  const [autoAdmit, setAutoAdmit] = useState(false);
  const [hint, setHint] = useState(false);
  const [source, setSource] = useState<'' | 'screen' | 'photos' | 'document' | 'camera'>('');
  const [deckState, setDeckState] = useState<DeckState | null>(null);
  const [docName, setDocName] = useState('');
  const [full, setFull] = useState(true);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [meetingEnded, setMeetingEnded] = useState(false);
  const [panel, setPanel] = useState<null | 'notes' | 'poll' | 'qa' | 'agenda'>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [recording, setRecording] = useState<LocalRecording | null>(null);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recSupported, setRecSupported] = useState(false);
  const toolsRef = useRef<ReturnType<typeof useMeetingTools> | null>(null);
  const captionsRef = useRef<ReturnType<typeof useCaptions> | null>(null);
  const [autoAudio, setAutoAudio] = useState(true);
  const [title, setTitle] = useState('');

  const soundRef = useRef(true);
  const toastTimer = useRef<any>(null);
  const everIn = useRef(false);
  const deckRef = useRef<Deck | null>(null);
  const camRef = useRef<MediaStream | null>(null);
  soundRef.current = soundOn;

  const pip = usePip();

  /* Documents, photos and camera open in full view. Screen sharing opens compact. */
  useEffect(() => { setFull(source !== 'screen'); }, [source]);

  function showToast(text: string, vars?: Vars) {
    setToast(t(text, vars));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }

  function pushFloater(emoji: string, who: string) {
    const id = Math.random().toString(36).slice(2);
    const left = 8 + Math.random() * 80;
    setFloaters((f) => f.slice(-14).concat([{ id, emoji, who, left }]));
    setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 3200);
  }

  const live = useLive(
    code, info?.displayName ?? null, !!info, info?.hostKey ?? '', !!info?.lowBandwidth,
    {
      onJoin: (n) => {
        showToast('{name} joined', { name: n });
        if (soundRef.current) sounds.join();
        toolsRef.current?.syncLateJoiner();
        captionsRef.current?.syncLateJoiner();
      },
      onCustom: (from, msg) => {
        if (msg.type === 't:cohost-key') {
          if (!from.host || typeof msg.key !== 'string') return;
          setInfo((prev: any) => {
            if (!prev || prev.hostKey === msg.key) return prev;
            const next = { ...prev, hostKey: msg.key, isHost: true, coHost: true };
            try { sessionStorage.setItem(`brigether:join:${code}`, JSON.stringify(next)); } catch {}
            return next;
          });
          showToast('{name} made you a co-host. Reconnecting...', { name: from.name });
          return;
        }
        if (msg.type === 't:cap' || msg.type === 't:captions') captionsRef.current?.handle(from, msg);
        else toolsRef.current?.handle(from, msg);
      },
      onLeave: (n) => { showToast('{name} left', { name: n }); if (soundRef.current) sounds.leave(); },
      onKnock: (n) => { showToast('{name} is waiting to join', { name: n }); if (soundRef.current) sounds.knock(); },
      onHand: (n, on) => {
        if (on) { showToast('{name} raised a hand', { name: n }); if (soundRef.current) sounds.message(); }
      },
      onReaction: (n, emoji) => { pushFloater(emoji, n); },
      onChat: () => { if (soundRef.current) sounds.message(); },
      onPresent: (n, on) => {
        showToast(on ? '{name} started presenting' : '{name} stopped presenting', { name: n });
        if (soundRef.current) sounds.message();
      },
      onMuted: () => {
        showToast('The host muted your microphone');
        if (soundRef.current) sounds.message();
      },
    },
  );
  const {
    status, isHost, peers, knockers, messages, localCam, localScreen,
    micOn, camOn, surface, audioBlocked,
  } = live;

  /* The meeting's owner keeps the register and summary. Co-hosts can run the meeting but not those. */
  const isOwner = isHost && !!info?.owner;

  const tools = useMeetingTools({
    isHost,
    myId: live.myId,
    myName: info?.displayName ?? '',
    send: live.sendMessage,
    onEvent: (text, vars) => { showToast(text, vars); if (soundRef.current) sounds.message(); },
  });
  toolsRef.current = tools;

  const captions = useCaptions({
    isHost,
    myName: info?.displayName ?? '',
    micOn,
    send: live.sendMessage,
    onEvent: (text, vars) => showToast(text, vars),
  });
  captionsRef.current = captions;

  /* ---------- data saver ---------- */
  useEffect(() => { setAutoAudio(getSettings().autoAudio); }, []);
  function changeAutoAudio(on: boolean) { setAutoAudio(on); saveSettings({ autoAudio: on }); }
  function changeAudioOnly(on: boolean) {
    live.setAudioOnly(on);
    showToast(on ? 'Audio only: video paused to save data' : 'Video is back on');
  }
  /* Weak connection for a few seconds: switch to audio only (once), if the person allows it. */
  const autoSwitched = useRef(false);
  useEffect(() => {
    if (!autoAudio || live.audioOnly || autoSwitched.current || live.quality !== 'poor') return;
    const t = setTimeout(() => {
      autoSwitched.current = true;
      live.setAudioOnly(true);
      showToast('Weak connection: switched to audio only to keep you talking. Tap the data meter to turn video back on.');
    }, 6000);
    return () => clearTimeout(t);
  }, [live.quality, live.audioOnly, autoAudio]); // eslint-disable-line

  useEffect(() => { setRecSupported(canRecord()); }, []);

  /* Recording timer */
  useEffect(() => {
    if (!recording) { setRecSeconds(0); return; }
    const t = setInterval(() => setRecSeconds(Math.floor((Date.now() - recording.startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [recording]);

  /* Q&A badge clears while the host has the Q&A open */
  useEffect(() => { if (panel === 'qa') tools.seenQuestions(); }, [panel, tools.unseenQuestions]); // eslint-disable-line
  // Only one thing docks on the right at a time: opening a panel closes the chat history.
  useEffect(() => { if (panel) setHistoryOpen(false); }, [panel]);

  async function toggleRecording() {
    if (recording) { recording.stop(); return; }
    showToast('Choose "This tab" and turn on "Share tab audio" so everyone is recorded.');
    try {
      const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '-');
      const rec = await startLocalRecording(`Brigether ${title || code} ${stamp}`, (saved) => {
        setRecording(null);
        tools.announceRecording(false);
        showToast(saved ? 'Recording saved to your Downloads' : 'Recording stopped. Nothing was captured.');
      });
      setRecording(rec);
      tools.announceRecording(true);
    } catch {
      showToast('Recording did not start. You can try again.');
    }
  }

  function pickTool(id: string) {
    setToolsOpen(false);
    if (id === 'record') { void toggleRecording(); return; }
    if (id === 'captions') {
      if (isHost) {
        const next = !captions.on;
        captions.setMeetingCaptions(next);
        showToast(next
          ? (captions.supported ? 'Captions are on for everyone' : 'Captions are on. Your browser cannot caption your own speech; use Chrome or Edge.')
          : 'Captions are off');
      } else {
        captions.setHidden(!captions.hidden);
      }
      return;
    }
    setPanel(panel === id ? null : (id as 'notes' | 'poll' | 'qa' | 'agenda'));
  }

  /* ---------- host: attendance register ---------- */
  const presentRef = useRef<{ identity: string; name: string; host?: boolean }[]>([]);
  presentRef.current = live.myId
    ? [{ identity: live.myId, name: info?.displayName ?? t('Host'), host: true }]
        .concat(peers.map((p) => ({ identity: p.id, name: p.name, host: p.host })))
    : [];
  const peerKey = peers.map((p) => p.id).join(',');
  useEffect(() => {
    if (!isOwner || status !== 'connected' || !live.myId) return;
    const report = () => { api.putAttendance(code, presentRef.current).catch(() => {}); };
    report();
    const t = setInterval(report, 30_000);
    return () => clearInterval(t);
  }, [isOwner, status, live.myId, peerKey, code]);

  /* ---------- host: keep poll results and Q&A for the summary ---------- */
  const savedPolls = useRef(new Set<string>());
  useEffect(() => {
    const p = tools.poll;
    if (!isOwner || !p || p.open || savedPolls.current.has(p.id)) return;
    savedPolls.current.add(p.id);
    api.saveRecap(code, { polls: [{ id: p.id, question: p.question, options: p.options, counts: p.counts ?? p.options.map(() => 0) }] }).catch(() => {});
  }, [isOwner, tools.poll, code]);

  const questionsForRecap = () => tools.questions.map((q) => ({ text: q.text, author: q.author, votes: q.votes.length, answered: q.answered }));
  useEffect(() => {
    if (!isOwner || tools.questions.length === 0) return;
    const t = setTimeout(() => { api.saveRecap(code, { questions: questionsForRecap() }).catch(() => {}); }, 4000);
    return () => clearTimeout(t);
  }, [isOwner, tools.questions, code]); // eslint-disable-line

  /* ---------- host: agenda changes are saved to the meeting ---------- */
  const agendaTimer = useRef<any>(null);
  function changeAgenda(items: AgendaItem[]) {
    tools.updateAgenda(items);
    clearTimeout(agendaTimer.current);
    if (isOwner) agendaTimer.current = setTimeout(() => { api.saveAgenda(code, items).catch(() => {}); }, 700);
  }

  /** Host leaving: close the attendance register and save the Q&A. */
  async function wrapUpAsHost() {
    if (!isOwner) return;
    await Promise.all([
      api.putAttendance(code, []).catch(() => {}),
      tools.questions.length ? api.saveRecap(code, { questions: questionsForRecap() }).catch(() => {}) : Promise.resolve(),
    ]);
  }

  const recLabel = `${Math.floor(recSeconds / 60)}:${String(recSeconds % 60).padStart(2, '0')}`;

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia);
  }, []);

  useEffect(() => {
    const raw = sessionStorage.getItem(`brigether:join:${code}`);
    if (!raw) { router.replace(`/meeting/lobby?code=${code}`); return; }
    setInfo(JSON.parse(raw));
  }, [code, router]);

  const sharing = !!localScreen;
  const presenterPeer = peers.find((p) => p.presenting);
  const presenting = sharing || !!presenterPeer;
  const raised = (handUp ? [t('You')] : []).concat(peers.filter((p) => p.hand).map((p) => p.name));

  const inRoom = status === 'connected';
  useEffect(() => {
    if (!inRoom) return;
    const t = setTimeout(() => setHint(true), 1500);
    return () => clearTimeout(t);
  }, [inRoom]);
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(false), 14000);
    return () => clearTimeout(t);
  }, [hint]);

  useEffect(() => { if (isHost && soundRef.current) sounds.join(); }, [isHost]);

  useEffect(() => {
    if (!code) return;
    api.getMeeting(code).then((m) => {
      setTitle(m?.title ?? '');
      if (Array.isArray(m?.agenda)) toolsRef.current?.loadAgenda(m.agenda);
    }).catch(() => {});
  }, [code]);

  /* Removed or turned away: check whether the host ended the meeting for everyone. */
  useEffect(() => {
    if (status !== 'removed' && status !== 'denied') return;
    api.getMeeting(code)
      .then((m) => { if (m && m.status === 'ended') setMeetingEnded(true); })
      .catch(() => {});
  }, [status, code]);

  /* When presenting ends, clean up documents, photos, camera and the floating panel. */
  useEffect(() => {
    if (sharing) return;
    if (deckRef.current) { deckRef.current.stop(); deckRef.current = null; }
    if (camRef.current) { camRef.current.getTracks().forEach((t) => t.stop()); camRef.current = null; }
    setSource('');
    setDeckState(null);
    pip.close();
  }, [sharing]); // eslint-disable-line

  /* Arrow keys: left and right change page, up and down scroll a document. */
  useEffect(() => {
    if (source !== 'photos' && source !== 'document') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') deckRef.current?.next();
      else if (e.key === 'ArrowLeft') deckRef.current?.prev();
      else if (source === 'document' && e.key === 'ArrowDown') { e.preventDefault(); deckRef.current?.scroll(1); }
      else if (source === 'document' && e.key === 'ArrowUp') { e.preventDefault(); deckRef.current?.scroll(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [source]);

  function toggleHand() {
    const next = !handUp;
    setHandUp(next);
    live.setHand(next);
  }
  function toggleAuto() {
    const next = !autoAdmit;
    setAutoAdmit(next);
    live.setAutoAdmit(next);
  }
  function toggleReact() {
    if (!reactOpen) { setComposerOpen(false); setPresentOpen(false); setLeaveOpen(false); }
    setReactOpen(!reactOpen);
  }
  function toggleChat() {
    if (!composerOpen) { setReactOpen(false); setPresentOpen(false); }
    setComposerOpen(!composerOpen);
  }
  function togglePresent() {
    if (sharing) { stopPresenting(); return; }
    if (!presentOpen) { setReactOpen(false); setComposerOpen(false); }
    setPresentOpen(!presentOpen);
  }

  async function presentScreen() {
    setPresentOpen(false);
    setSource('screen');
    await live.startShare();
  }
  async function presentDocument(file: File | null) {
    setPresentOpen(false);
    if (!file) return;
    showToast('Opening your document...');
    try {
      const deck = await startDocument(file, (s) => setDeckState(s));
      const ok = await live.shareCustom(deck.track, () => { stopPresenting(); });
      if (!ok) { deck.stop(); showToast('Could not start presenting. Try again.'); return; }
      deckRef.current = deck;
      setDocName(file.name);
      setSource('document');
    } catch (e: any) {
      showToast(e && e.message ? e.message : 'Could not open that file.');
    }
  }
  async function presentPhotos(files: File[]) {
    setPresentOpen(false);
    if (files.length === 0) return;
    const deck = await startSlides(files, (s) => setDeckState(s));
    if (!deck) { showToast('Could not open those pictures. Choose image files.'); return; }
    const ok = await live.shareCustom(deck.track, () => { stopPresenting(); });
    if (!ok) { deck.stop(); showToast('Could not start presenting. Try again.'); return; }
    deckRef.current = deck;
    setSource('photos');
  }
  async function presentCamera() {
    setPresentOpen(false);
    if (camOn) {
      await live.toggleCam();
      showToast('Your own camera is off while you show the rear camera.');
    }
    const stream = await startRearCamera();
    if (!stream) { showToast('Could not open the camera. Allow camera access and try again.'); return; }
    const ok = await live.shareCustom(stream.getVideoTracks()[0], () => { stopPresenting(); });
    if (!ok) { stream.getTracks().forEach((t) => t.stop()); showToast('Could not start presenting. Try again.'); return; }
    camRef.current = stream;
    setSource('camera');
  }
  async function stopPresenting() {
    if (deckRef.current) { deckRef.current.stop(); deckRef.current = null; }
    if (camRef.current) { camRef.current.getTracks().forEach((t) => t.stop()); camRef.current = null; }
    await live.unshareCustom();
    await live.stopShare();
    setSource('');
    setDeckState(null);
  }

  function muteGuest(p: LivePeer) {
    live.muteOne(p.id);
    showToast('Muted {name}', { name: p.name });
  }
  function muteEveryone() {
    live.muteAll();
    showToast('Everyone was muted');
  }
  function makeCoHost(p: LivePeer) {
    if (!info?.hostKey) return;
    if (!window.confirm(t('Make {name} a co-host? They will be able to let people in, mute or remove people, and run polls in this meeting.', { name: p.name }))) return;
    live.sendTo(p.id, { type: 't:cohost-key', key: info.hostKey });
    showToast('{name} is becoming a co-host', { name: p.name });
  }
  function removeGuest(p: LivePeer) {
    if (window.confirm(t('Remove {name} from the meeting?', { name: p.name }))) live.removePeer(p.id);
  }
  function leave() {
    setLeaveOpen(false);
    void wrapUpAsHost();
    recording?.stop();
    stopPresenting();
    live.leave();
    router.push('/');
  }
  async function endForEveryone() {
    if (ending) return;
    setEnding(true);
    recording?.stop();
    stopPresenting();
    /* Mark it ended first, so the people being removed see "The host ended the meeting". */
    await api.endMeeting(code).catch(() => {});
    await wrapUpAsHost();
    await live.removeEveryone().catch(() => {});
    live.leave();
    router.push('/');
  }
  async function copyInvite() {
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    const link = `${window.location.origin}${base}/meeting/lobby/?code=${code}`;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  }
  async function floatPanel() {
    const ok = await pip.open(380, 560);
    if (!ok) showToast('Could not open the floating panel in this browser.');
  }

  if (!info) return <main id="main" className="min-h-[100dvh] bg-ink grid place-items-center text-white/60">{t('Joining...')}</main>;

  if (status === 'connected') everIn.current = true;
  if (status === 'removed' || !everIn.current) {
    return <WaitingScreen status={meetingEnded ? 'ended' : status} code={code} name={info.displayName} onLeave={() => { live.leave(); router.push('/'); }} />;
  }

  const initial = info.displayName.charAt(0).toUpperCase();
  const ctrl = 'w-10 h-10 sm:w-12 sm:h-12 rounded-full grid place-items-center transition relative';
  const count = peers.length + 1;
  const alone = peers.length === 0;
  const selfShowsVideo = camOn && !!localCam;
  const shortName = docName.length > 32 ? docName.slice(0, 29) + '…' : docName;
  const sourceLabel =
    source === 'photos' ? t('photos')
    : source === 'camera' ? t('your camera')
    : source === 'document' ? shortName
    : t(SURFACE[surface] ?? 'your screen');
  const slides = deckRef.current && deckState && (source === 'photos' || source === 'document')
    ? {
        index: deckState.index,
        count: deckState.count,
        unit: (source === 'photos' ? 'Photo' : 'Page') as 'Photo' | 'Page',
        prev: () => deckRef.current?.prev(),
        next: () => deckRef.current?.next(),
        canScroll: deckState.canScroll,
        scroll: (d: 1 | -1) => deckRef.current?.scroll(d),
        fit: deckState.fit,
        toggleFit: () => deckRef.current?.toggleFit(),
        showFit: source === 'document',
      }
    : null;

  const selfTile = (compact: boolean) => (
    <div className={`relative overflow-hidden bg-white/5 ring-1 ring-white/10 grid place-items-center aspect-video ${compact ? 'rounded-2xl' : 'rounded-[2rem]'} ${!compact && alone ? 'max-h-[62vh] w-full max-w-4xl' : ''}`}>
      <MediaView track={localCam} show={selfShowsVideo} mirror />
      {!selfShowsVideo && (
        <div className={`absolute rounded-full bg-brand text-ink font-extrabold grid place-items-center ${compact ? 'w-12 h-12 text-xl' : 'w-24 h-24 text-4xl'}`}>{initial}</div>
      )}
      {handUp && <HandBadge small={compact} />}
      <span className={`absolute bg-black/60 rounded-full inline-flex items-center gap-1.5 ${compact ? 'left-2 bottom-2 text-xs px-2.5 py-1' : 'left-4 bottom-4 text-sm px-3.5 py-1.5'}`}>
        {!micOn && <Icon name="micOff" className="w-3 h-3 text-red-400" />}
        {info.displayName} ({t('You')})
        {isHost && <HostChip />}
      </span>
    </div>
  );

  const peerTile = (p: LivePeer, i: number, compact: boolean) => {
    const showVid = p.camOn && !!p.cam;
    const tool = compact ? 'w-7 h-7' : 'w-9 h-9';
    const toolIcon = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';
    return (
      <div key={p.id} className={`relative aspect-video bg-white/5 ring-1 ring-white/10 grid place-items-center overflow-hidden ${compact ? 'rounded-2xl' : 'rounded-[2rem]'}`}>
        <MediaView track={p.cam} show={showVid} />
        {!showVid && (
          <div className={`absolute rounded-full font-extrabold grid place-items-center text-ink ${i % 2 ? 'bg-white' : 'bg-emerald-400'} ${compact ? 'w-12 h-12 text-xl' : 'w-24 h-24 text-4xl'}`}>
            {p.name.charAt(0).toUpperCase()}
          </div>
        )}
        {p.hand && <HandBadge small={compact} />}
        {isHost && !p.host && (
          <div className="absolute top-2 left-2 flex gap-1.5">
            {p.micOn && (
              <button onClick={() => muteGuest(p)} aria-label={`Mute ${p.name}`} title={`Mute ${p.name}`}
                className={`${tool} rounded-full bg-black/60 hover:bg-black/80 grid place-items-center`}>
                <Icon name="micOff" className={toolIcon} />
              </button>
            )}
            {isOwner && (
              <button onClick={() => makeCoHost(p)} aria-label={t('Make {name} a co-host', { name: p.name })} title={t('Make {name} a co-host', { name: p.name })}
                className={`${tool} rounded-full bg-black/60 hover:bg-brand hover:text-ink grid place-items-center`}>
                <Icon name="crown" className={toolIcon} />
              </button>
            )}
            <button onClick={() => removeGuest(p)} aria-label={t('Remove {name} from the meeting', { name: p.name })} title={t('Remove {name}', { name: p.name })}
              className={`${tool} rounded-full bg-black/60 hover:bg-danger grid place-items-center`}>
              <Icon name="ban" className={toolIcon} />
            </button>
          </div>
        )}
        <span className={`absolute bg-black/60 rounded-full inline-flex items-center gap-1.5 ${compact ? 'left-2 bottom-2 text-xs px-2.5 py-1' : 'left-4 bottom-4 text-sm px-3.5 py-1.5'}`}>
          {!p.micOn && <Icon name="micOff" className="w-3 h-3 text-red-400" />}
          {p.presenting && <Icon name="screen" className="w-3.5 h-3.5 text-brand" />}
          {p.name}
          {p.host && <HostChip />}
        </span>
      </div>
    );
  };

  /* Desktop: a side panel or the chat history docks on the right and the videos make room for it. */
  const docked = !!panel || historyOpen;
  /* Desktop gallery: pick columns like Google Meet and size the grid so every row fits on screen. */
  const cols = count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : count <= 16 ? 4 : 5;
  const rows = Math.ceil(count / cols);
  const galleryStyle = {
    '--cols': cols,
    '--fitw': `min(100%, calc((100dvh - 13rem - ${rows - 1}rem) / ${rows} * 16 / 9 * ${cols} + ${cols - 1}rem))`,
  } as React.CSSProperties;

  const shareDisabled = !!presenterPeer && !sharing;
  const shareTitle = presenterPeer && !sharing
    ? t('{name} is presenting', { name: presenterPeer.name })
    : sharing ? t('Stop presenting') : t('Present');

  return (
    <div className="theme-light relative min-h-[100dvh] bg-ink text-white flex flex-col">
      <Backdrop dark />

      <header className="relative z-10 flex justify-center pt-4 px-3">
        <div className="max-w-full bg-white/10 backdrop-blur rounded-full pl-3 pr-1.5 py-1.5 flex items-center gap-1.5 sm:gap-3 text-xs sm:text-sm">
          <span className="hidden sm:inline-flex"><Logo size="w-7 h-7" light /></span>
          <span className="font-mono tracking-[0.12em] sm:tracking-[0.25em] font-semibold">{code}</span>
          <span className="bg-white/10 px-2.5 py-1 rounded-full font-medium inline-flex items-center gap-1.5" aria-label={t('{n} in the meeting', { n: count })}>
            <Icon name="users" className="w-4 h-4" /> {count}
          </span>
          <DataMeter getUsage={live.getUsage} quality={live.quality} audioOnly={live.audioOnly} onAudioOnly={changeAudioOnly}
            autoAudio={autoAudio} onAutoAudio={changeAutoAudio} />
          {presenting && <span className="text-xs bg-brand text-ink font-bold px-2.5 py-1 rounded-full">{t('Presenting')}</span>}
          {info.lowBandwidth && <span className="hidden sm:inline text-xs bg-brand/25 text-brand px-2.5 py-1 rounded-full">{t('Low-data')}</span>}
          <button onClick={() => setSoundOn(!soundOn)} aria-pressed={soundOn} aria-label={soundOn ? t('Mute notification sounds') : t('Turn on notification sounds')}
            className="bg-white/10 hover:bg-white/20 w-9 h-9 rounded-full grid place-items-center">
            <Icon name={soundOn ? 'bell' : 'bellOff'} className="w-4 h-4" />
          </button>
          {tools.recordingBy && (
            <span className="bg-danger text-white text-xs font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1.5"
              title={t('{name} is recording this meeting', { name: tools.recordingBy })} role="status">
              <span className="w-2 h-2 rounded-full bg-white motion-safe:animate-pulse" /> REC{recording ? ` ${recLabel}` : ''}
            </span>
          )}
          <button onClick={() => setPanel(panel === 'notes' ? null : 'notes')} aria-pressed={panel === 'notes'} aria-label={t('My notes')} title={t('My notes')}
            className={`px-3 py-2 rounded-full inline-flex items-center gap-2 font-medium ${panel === 'notes' ? 'bg-brand text-ink' : 'bg-white/10 hover:bg-white/20'}`}>
            <Icon name="note" className="w-4 h-4" /> <span className="hidden sm:inline">{t('Notes')}</span>
          </button>
          <button onClick={() => setToolsOpen(!toolsOpen)} aria-expanded={toolsOpen} aria-haspopup="menu" aria-label={t('Meeting tools')} title={t('Polls, Q&A and recording')}
            className={`relative px-3 py-2 rounded-full inline-flex items-center gap-2 font-medium ${toolsOpen || panel === 'poll' || panel === 'qa' ? 'bg-brand text-ink' : 'bg-white/10 hover:bg-white/20'}`}>
            <Icon name="tools" className="w-4 h-4" /> <span className="hidden sm:inline">{t('Tools')}</span>
            {(tools.unseenQuestions > 0 || (!isHost && tools.poll?.open && tools.poll.mine === undefined)) && (
              <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[10px] font-bold grid place-items-center">
                {tools.unseenQuestions > 0 ? tools.unseenQuestions : '1'}
              </span>
            )}
          </button>
          <button onClick={copyInvite} className="bg-white/10 hover:bg-white/20 px-3 py-2 rounded-full inline-flex items-center gap-2 font-medium">
            <Icon name={copied ? 'check' : 'copy'} className="w-4 h-4" /> <span className="hidden sm:inline">{copied ? t('Copied') : t('Invite')}</span>
          </button>
        </div>
      </header>

      {isHost && (
        <AdmitPanel
          knockers={knockers}
          autoAdmit={autoAdmit}
          onToggleAuto={toggleAuto}
          onAdmit={live.admit}
          onDeny={live.deny}
          onAdmitAll={live.admitAll}
          onMuteAll={peers.length > 0 ? muteEveryone : undefined}
        />
      )}

      {hint && !micOn && !camOn && !sharing && (
        <div role="status" className="relative z-10 flex justify-center mt-2 px-3">
          <div className="max-w-full bg-white/10 backdrop-blur rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-2 text-xs sm:text-sm">
            <Icon name="micOff" className="w-4 h-4 text-red-300 shrink-0" />
            <span>{t('Your mic and camera are off. Use the buttons below to turn them on.')}</span>
            <button onClick={() => setHint(false)} aria-label={t('Dismiss')}
              className="w-8 h-8 rounded-full hover:bg-white/15 grid place-items-center shrink-0">
              <Icon name="x" className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {audioBlocked && (
        <div className="relative z-10 flex justify-center mt-2 px-3">
          <button onClick={live.enableAudio} className="bg-brand text-ink font-bold px-4 py-2 rounded-full text-sm">
            {t('Tap to turn on sound')}
          </button>
        </div>
      )}

      {status === 'error' && (
        <p className="relative z-10 text-center text-xs text-red-300 mt-2 px-4" role="alert">
          {t('The connection was lost. Check your internet connection and reload the page.')}
        </p>
      )}

      {toast && (
        <div role="status" className="fixed top-20 inset-x-0 flex justify-center z-40 px-4 pointer-events-none">
          <div className="bg-brand text-ink font-bold px-5 py-2.5 rounded-full shadow-2xl text-center max-w-sm">{toast}</div>
        </div>
      )}

      <main id="main" className={`relative z-10 flex-1 flex flex-col items-center justify-center px-4 pt-4 pb-28 gap-5 transition-[padding] duration-300 ${docked ? 'lg:pr-[24.5rem]' : ''}`}>
        {sharing && !full && (
          <button onClick={() => setFull(true)}
            className="fixed bottom-[5.25rem] sm:bottom-[6.75rem] right-3 z-20 bg-brand text-ink text-sm font-bold px-4 py-2.5 rounded-full shadow-2xl inline-flex items-center gap-2">
            <Icon name="expand" className="w-4 h-4" /> {t('Full view')}
          </button>
        )}
        {sharing && full ? (
          <PresenterStage
            track={localScreen}
            label={t('Presenting {what}', { what: sourceLabel })}
            peers={peers}
            raised={raised}
            slides={slides}
            isHost={isHost}
            composerOpen={composerOpen}
            canFloat={pip.supported}
            floating={!!pip.win}
            onFloat={floatPanel}
            onUnfloat={pip.close}
            onShrink={() => setFull(false)}
            onStop={stopPresenting}
          />
        ) : sharing ? (
          <PresenterPanel
            variant="page"
            sourceLabel={sourceLabel}
            previewTrack={localScreen}
            raised={raised}
            peers={peers}
            messages={messages}
            slides={slides}
            micOn={micOn}
            camOn={camOn}
            onToggleMic={live.toggleMic}
            onToggleCam={live.toggleCam}
            onStop={stopPresenting}
            canFloat={pip.supported}
            floating={!!pip.win}
            onFloat={floatPanel}
            onUnfloat={pip.close}
            tiles={peers.map((p, i) => peerTile(p, i, true))}
          />
        ) : presenterPeer ? (
          <div className="w-full max-w-7xl grid gap-4 lg:grid-cols-[minmax(0,1fr)_15rem]">
            {presenterPeer.screen ? (
              <ShareStage
                track={presenterPeer.screen}
                label={t('{name} is presenting', { name: presenterPeer.name })}
                className="rounded-[2rem] ring-1 ring-white/10 aspect-video lg:aspect-auto lg:h-[calc(100vh-12rem)]"
              />
            ) : (
              <div className="rounded-[2rem] bg-black ring-1 ring-white/10 aspect-video lg:aspect-auto lg:h-[calc(100vh-12rem)] grid place-items-center text-center px-6">
                <div>
                  <Icon name="screen" className="w-12 h-12 mx-auto mb-3 text-brand" />
                  <p className="text-xl font-bold">{t('{name} is presenting', { name: presenterPeer.name })}</p>
                  <p className="text-sm text-white/55 mt-2">{t('Loading their screen...')}</p>
                </div>
              </div>
            )}
            <div className="space-y-3 lg:h-[calc(100vh-12rem)] lg:overflow-y-auto">
              <HandsBar names={raised} />
              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-1 gap-2 content-start">
                {selfTile(true)}
                {peers.map((p, i) => peerTile(p, i, true))}
              </div>
            </div>
          </div>
        ) : alone ? (
          <>
            {selfTile(false)}
            <p className="text-sm text-white/55 text-center">
              {t('Waiting for others. Share this code to invite them:')} <span className="font-mono tracking-widest text-white">{code}</span>
            </p>
          </>
        ) : (
          <div style={galleryStyle}
            className="w-full max-w-5xl grid gap-4 sm:grid-cols-2 lg:max-w-none lg:w-[var(--fitw)] lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))]">
            {selfTile(false)}
            {peers.map((p, i) => peerTile(p, i, false))}
          </div>
        )}
      </main>

      {pip.win && sharing && createPortal(
        <PresenterPanel
          variant="pip"
          sourceLabel={sourceLabel}
          raised={raised}
          peers={peers}
          messages={messages}
          slides={slides}
          micOn={micOn}
          camOn={camOn}
          onToggleMic={live.toggleMic}
          onToggleCam={live.toggleCam}
          onStop={stopPresenting}
        />,
        pip.win.document.body,
      )}

      {toolsOpen && (
        <ToolsMenu
          onClose={() => setToolsOpen(false)}
          onPick={pickTool}
          items={[
            { id: 'poll', icon: 'poll', label: t('Polls'), hint: isHost ? t('Ask a question, everyone taps an answer') : (tools.poll?.open ? t('A poll is open: answer it') : t('See the current poll')), badge: !isHost && tools.poll?.open && tools.poll.mine === undefined ? 1 : 0 },
            { id: 'qa', icon: 'qa', label: t('Q&A'), hint: t('Ask questions and vote for the best ones'), badge: tools.unseenQuestions },
            ...(isHost && recSupported ? [{
              id: 'record', icon: 'record', danger: !!recording,
              label: recording ? t('Stop recording ({time})', { time: recLabel }) : t('Record'),
              hint: recording ? t('Saves the video to this computer') : t('Saved on this computer only. Everyone sees REC.'),
            }] : []),
            ...(isHost
              ? [{ id: 'captions', icon: 'captions', label: captions.on ? t('Turn captions off') : t('Live captions'), hint: captions.on ? t('Captions are on for everyone') : t('Speech shown as text for everyone') }]
              : captions.on
                ? [{ id: 'captions', icon: 'captions', label: captions.hidden ? t('Show captions') : t('Hide captions'), hint: t('Captions are on in this meeting') }]
                : []),
            { id: 'agenda', icon: 'agenda', label: t('Agenda'), hint: tools.agenda.length ? t('{done} of {total} points done', { done: tools.agenda.filter((a) => a.done).length, total: tools.agenda.length }) : (isHost ? t('Plan the points to cover') : t('See what will be covered')) },
            { id: 'notes', icon: 'note', label: t('My notes'), hint: t('Private notes, saved to your account') },
          ]}
        />
      )}

      {panel === 'notes' && <NotesPanel code={code} title={title} onClose={() => setPanel(null)} />}
      {panel === 'agenda' && (
        <AgendaPanel isHost={isHost} items={tools.agenda} onChange={changeAgenda} onClose={() => setPanel(null)} />
      )}
      {panel === 'poll' && (
        <PollPanel
          isHost={isHost} poll={tools.poll} peerCount={peers.length}
          onStart={tools.startPoll} onEnd={tools.endPoll} onClear={tools.clearPoll} onVote={tools.vote}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'qa' && (
        <QAPanel
          isHost={isHost} myId={live.myId} questions={tools.questions}
          onAsk={tools.ask} onUpvote={tools.upvote} onAnswered={tools.markAnswered} onDismiss={tools.dismiss}
          onClose={() => setPanel(null)}
        />
      )}
      {!isHost && panel !== 'poll' && tools.poll?.open && tools.poll.mine === undefined && (
        <PollPopup poll={tools.poll} onVote={tools.vote} onOpen={() => setPanel('poll')} docked={docked} />
      )}

      {captions.on && !captions.hidden && <CaptionsOverlay lines={captions.lines} lifted={composerOpen || reactOpen} docked={docked} />}

      <ChatOverlay messages={messages} lifted={composerOpen || (sharing && full && !!slides)} />
      {composerOpen && <ChatComposer onSend={live.sendChat} onShowAll={() => { setPanel(null); setHistoryOpen(true); }} />}
      {historyOpen && <ChatHistory messages={messages} onClose={() => setHistoryOpen(false)} />}

      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-20 bottom-24 z-30 overflow-hidden">
        {floaters.map((f) => (
          <div key={f.id} className="float-emoji absolute bottom-0 flex flex-col items-center" style={{ left: `${f.left}%` }}>
            <span className="text-5xl drop-shadow-lg">{f.emoji}</span>
            <span className="text-xs bg-black/60 px-2 py-0.5 rounded-full mt-1">{f.who}</span>
          </div>
        ))}
      </div>

      {presentOpen && (
        <PresentMenu
          canScreen={canShare}
          onScreen={presentScreen}
          onDocument={presentDocument}
          onPhotos={presentPhotos}
          onCamera={presentCamera}
          onClose={() => setPresentOpen(false)}
        />
      )}

      {reactOpen && (
        <div className="fixed bottom-[4.75rem] sm:bottom-24 inset-x-0 flex justify-center z-30 px-3 pb-[env(safe-area-inset-bottom)]">
          <div role="group" aria-label={t('Reactions')} className="bg-white text-ink rounded-3xl p-2 flex flex-col gap-1.5 shadow-2xl">
            <div className="flex gap-1 justify-center">
              {QUICK.map((e) => (
                <button key={e} onClick={() => { pushFloater(e, t('You')); live.sendReaction(e); }} aria-label={t('React {emoji}', { emoji: e })}
                  className="w-10 h-10 rounded-full text-xl hover:bg-sand active:scale-90 transition">
                  {e}
                </button>
              ))}
            </div>
            <button onClick={toggleHand} aria-pressed={handUp}
              className={`w-full h-10 rounded-full font-semibold text-sm transition inline-flex items-center justify-center gap-2 ${handUp ? 'bg-brand' : 'bg-sand hover:bg-ink/10'}`}>
              <Icon name="hand" className="w-4 h-4" /> {handUp ? t('Lower hand') : t('Raise hand')}
            </button>
          </div>
        </div>
      )}

      <footer className="fixed bottom-3 sm:bottom-5 inset-x-0 flex justify-center z-20 px-3 pb-[env(safe-area-inset-bottom)]">
        <div className="bg-white text-ink rounded-full p-1.5 sm:p-2 flex items-center gap-1.5 sm:gap-2 shadow-2xl">
          <button onClick={live.toggleMic} aria-label={micOn ? t('Mute microphone') : t('Unmute microphone')} aria-pressed={!micOn}
            className={`${ctrl} ${micOn ? 'bg-sand hover:bg-ink/10' : 'bg-danger text-white'}`}>
            <Icon name={micOn ? 'mic' : 'micOff'} />
          </button>
          <button onClick={live.toggleCam} aria-label={camOn ? t('Turn off camera') : t('Turn on camera')} aria-pressed={!camOn}
            className={`${ctrl} ${camOn ? 'bg-sand hover:bg-ink/10' : 'bg-danger text-white'}`}>
            <Icon name={camOn ? 'video' : 'videoOff'} />
          </button>
          <button onClick={togglePresent} disabled={shareDisabled}
            aria-label={shareTitle} title={shareTitle} aria-pressed={sharing || presentOpen}
            className={`${ctrl} disabled:opacity-35 disabled:cursor-not-allowed ${sharing || presentOpen ? 'bg-brand' : 'bg-sand hover:bg-ink/10'}`}>
            <Icon name="screen" />
          </button>
          <button onClick={toggleReact} aria-label={t('Reactions and raise hand')} aria-pressed={reactOpen}
            className={`${ctrl} ${reactOpen ? 'bg-brand' : 'bg-sand hover:bg-ink/10'}`}>
            <Icon name="smile" />
            {handUp && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-brand text-ink grid place-items-center" aria-hidden="true">
                <Icon name="hand" className="w-3 h-3" />
              </span>
            )}
          </button>
          <button onClick={toggleChat} aria-label={t('Type a message')} aria-pressed={composerOpen}
            className={`${ctrl} ${composerOpen ? 'bg-brand' : 'bg-sand hover:bg-ink/10'}`}>
            <Icon name="chat" />
          </button>
          <button onClick={isOwner ? () => setLeaveOpen(!leaveOpen) : leave} aria-expanded={isOwner ? leaveOpen : undefined}
            className="h-10 sm:h-12 px-3.5 sm:px-6 rounded-full bg-danger text-white font-semibold hover:brightness-110">{t('Leave')}</button>
        </div>
      </footer>

      {isOwner && leaveOpen && (
        <div className="fixed bottom-[4.75rem] sm:bottom-24 inset-x-0 flex justify-center z-30 px-3 pb-[env(safe-area-inset-bottom)]">
          <div role="menu" aria-label={t('Leave options')} className="bg-white text-ink rounded-3xl p-2 shadow-2xl w-full max-w-xs space-y-1.5">
            <button role="menuitem" onClick={leave}
              className="w-full h-12 rounded-2xl bg-sand hover:bg-ink/10 font-semibold text-sm">
              {t('Leave meeting')}
              <span className="block text-xs font-normal text-ink/55 -mt-0.5">{t('Others can keep talking')}</span>
            </button>
            <button role="menuitem" onClick={endForEveryone} disabled={ending}
              className="w-full h-12 rounded-2xl bg-danger text-white hover:brightness-110 font-semibold text-sm disabled:opacity-60">
              {ending ? t('Ending...') : t('End meeting for everyone')}
            </button>
            <button onClick={() => setLeaveOpen(false)} className="w-full h-9 text-sm text-ink/60 underline">{t('Cancel')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LivePage() {
  return (
    <Suspense fallback={null}>
      <LiveInner />
    </Suspense>
  );
}
