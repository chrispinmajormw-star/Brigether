'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMsg, CallStatus, Knocker } from './useCall';
import { TOKEN_BASE } from './liveConfig';

export type LiveStatus = CallStatus | 'removed';

export type LivePeer = {
  id: string;
  name: string;
  host: boolean;
  presenting: boolean;
  hand: boolean;
  cam: any;
  screen: any;
  micOn: boolean;
  camOn: boolean;
};
type Handlers = {
  onJoin?: (name: string) => void;
  onLeave?: (name: string) => void;
  onChat?: (m: ChatMsg) => void;
  onPresent?: (name: string, on: boolean) => void;
  onReaction?: (name: string, emoji: string) => void;
  onHand?: (name: string, on: boolean) => void;
  onKnock?: (name: string) => void;
  onMuted?: () => void;
  /* Meeting tools (polls, Q&A, recording notice). Messages have types starting with "t:". */
  onCustom?: (from: { id: string; name: string; host: boolean }, msg: any) => void;
};

/*
  LiveKit meeting engine.
  - Hosts get a full token. Guests get a locked token (cannot send or receive).
  - The Worker unlocks a guest when the host presses Admit, and removes people on request.
  - Mute requests are sent as data messages. They are only obeyed when they come from the host.
*/
export function useLive(
  code: string,
  name: string | null,
  enabled: boolean,
  hostKey: string,
  lowBandwidth: boolean,
  handlers: Handlers,
) {
  const [status, setStatus] = useState<LiveStatus>('idle');
  const [isHost, setIsHost] = useState(false);
  const [peers, setPeers] = useState<LivePeer[]>([]);
  const [knockers, setKnockers] = useState<Knocker[]>([]);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [localCam, setLocalCam] = useState<any>(null);
  const [localScreen, setLocalScreen] = useState<any>(null);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [surface, setSurface] = useState('');
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [myId, setMyId] = useState('');
  /* Data saver: when on, other people's cameras are not downloaded and your camera is off. */
  const [audioOnly, setAudioOnlyState] = useState(lowBandwidth);
  const [quality, setQuality] = useState<string>('unknown');
  const audioOnlyRef = useRef(lowBandwidth);
  const usageRef = useRef(new Map<string, { sent: number; received: number }>());

  const roomRef = useRef<any>(null);
  const admittedRef = useRef(false);
  const handRef = useRef(false);
  const autoRef = useRef(false);
  const leavingRef = useRef(false);
  const lowRef = useRef(lowBandwidth);
  const syncRef = useRef<() => void>(() => {});
  const actions = useRef({
    admit: (_id: string) => {},
    deny: (_id: string) => {},
    admitAll: () => {},
    remove: (_id: string) => {},
    removeAll: async () => {},
    applyAudioOnly: (_on: boolean) => {},
  });
  const h = useRef(handlers);
  h.current = handlers;
  lowRef.current = lowBandwidth;

  const sendData = useCallback((msg: any) => {
    const r = roomRef.current;
    if (!r || !admittedRef.current) return;
    try {
      const p = r.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(msg)), { reliable: true });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }, []);

  useEffect(() => {
    if (!enabled || !code || !name || !TOKEN_BASE) return;
    const myName: string = name;
    let dead = false;
    let room: any = null;
    let lk: any = null;
    let host = false;
    let terminal = false;
    let poll: any = null;
    const announced = new Map<string, string>();
    const presenting = new Map<string, boolean>();
    const knocked = new Set<string>();
    const hidden = new Set<string>();
    const hands = new Set<string>();

    const isWaiting = (p: any) => !!p && !!p.permissions && p.permissions.canPublish === false;

    const post = (path: string, payload: any) =>
      fetch(`${TOKEN_BASE}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.ok).catch(() => false);

    const syncLocal = () => {
      if (dead || !room || !lk) return;
      const lp = room.localParticipant;
      setMicOn(!!lp.isMicrophoneEnabled);
      setCamOn(!!lp.isCameraEnabled);
      const cam = lp.getTrackPublication(lk.Track.Source.Camera);
      setLocalCam(cam && cam.track && !cam.isMuted ? cam.track : null);
      const scr = lp.getTrackPublication(lk.Track.Source.ScreenShare);
      const st = scr && scr.track ? scr.track : null;
      setLocalScreen(st);
      if (st) {
        try { setSurface(String(st.mediaStreamTrack.getSettings().displaySurface || '')); } catch {}
      } else {
        setSurface('');
      }
    };
    syncRef.current = syncLocal;

    const resubscribe = () => {
      try {
        room.remoteParticipants.forEach((p: any) => {
          if (isWaiting(p) || !p.trackPublications) return;
          p.trackPublications.forEach((pub: any) => {
            if (audioOnlyRef.current && lk && pub.source === lk.Track.Source.Camera) return;
            if (pub && !pub.isSubscribed && typeof pub.setSubscribed === 'function') pub.setSubscribed(true);
          });
        });
      } catch {}
    };

    const refresh = () => {
      if (dead || !room || !lk) return;
      const list: LivePeer[] = [];
      const wait: Knocker[] = [];
      const seen = new Set<string>();
      let hostHere = false;

      room.remoteParticipants.forEach((p: any) => {
        const id: string = p.identity;
        const pname: string = p.name || 'Guest';
        const isH = id.indexOf('h-') === 0;
        seen.add(id);
        if (isH) hostHere = true;

        if (isWaiting(p)) {
          if (!hidden.has(id)) wait.push({ id, name: pname });
          if (host && !knocked.has(id)) {
            knocked.add(id);
            if (autoRef.current) actions.current.admit(id);
            else h.current.onKnock?.(pname);
          }
          return;
        }

        if (!announced.has(id)) {
          announced.set(id, pname);
          if (admittedRef.current) {
            h.current.onJoin?.(pname);
            if (handRef.current) sendData({ type: 'hand', on: true });
          }
        }
        const camPub = p.getTrackPublication(lk.Track.Source.Camera);
        const scrPub = p.getTrackPublication(lk.Track.Source.ScreenShare);
        const sharing = !!p.isScreenShareEnabled;
        const before = presenting.get(id) || false;
        if (sharing !== before) {
          presenting.set(id, sharing);
          if (admittedRef.current) h.current.onPresent?.(pname, sharing);
        }
        list.push({
          id,
          name: pname,
          host: isH,
          presenting: sharing,
          hand: hands.has(id),
          cam: camPub && camPub.track && !camPub.isMuted ? camPub.track : null,
          screen: scrPub && scrPub.track ? scrPub.track : null,
          micOn: !!p.isMicrophoneEnabled,
          camOn: !!p.isCameraEnabled,
        });
      });

      const gone: string[] = [];
      announced.forEach((_nm, id) => { if (!seen.has(id)) gone.push(id); });
      gone.forEach((id) => {
        const nm = announced.get(id) || 'Someone';
        announced.delete(id);
        presenting.delete(id);
        hands.delete(id);
        if (admittedRef.current) h.current.onLeave?.(nm);
      });
      knocked.forEach((id) => { if (!seen.has(id)) knocked.delete(id); });

      setPeers(list);
      setKnockers(wait);
      if (!admittedRef.current && !terminal) setStatus(hostHere ? 'waiting' : 'nohost');
    };

    /* Mic and camera start OFF. They come on only if the person chose so in the lobby. */
    const startMedia = async () => {
      const lp = room.localParticipant;
      let pre: any = {};
      try { pre = JSON.parse(sessionStorage.getItem(`brigether:join:${code}`) || '{}'); } catch {}
      if (pre.mic) {
        try { await lp.setMicrophoneEnabled(true); } catch {}
      }
      if (pre.cam && !lowRef.current) {
        try { await lp.setCameraEnabled(true); } catch {}
      }
      syncLocal();
    };

    const checkAdmission = () => {
      if (admittedRef.current || dead || !room) return;
      const perm = room.localParticipant.permissions;
      if (perm && perm.canPublish === true) {
        admittedRef.current = true;
        if (poll) { clearInterval(poll); poll = null; }
        setStatus('connected');
        resubscribe();
        setTimeout(resubscribe, 1500);
        setTimeout(resubscribe, 4000);
        startMedia();
        refresh();
      }
    };

    const onSub = (track: any, pub?: any) => {
      if (audioOnlyRef.current && track && track.kind === 'video' && pub && lk && pub.source === lk.Track.Source.Camera) {
        try { pub.setSubscribed(false); } catch {}
        refresh();
        return;
      }
      try {
        if (track.kind === 'audio') {
          const el = track.attach();
          el.style.display = 'none';
          el.setAttribute('data-bg-audio', '1');
          document.body.appendChild(el);
        }
      } catch {}
      refresh();
    };
    const onUnsub = (track: any) => {
      try {
        if (track.kind === 'audio') track.detach().forEach((el: any) => el.remove());
      } catch {}
      refresh();
    };
    const onPerm = (_prev: any, p: any) => {
      if (p && room && p.identity === room.localParticipant.identity) checkAdmission();
      refresh();
    };
    const onData = (payload: Uint8Array, p: any) => {
      if (!admittedRef.current || !p || isWaiting(p)) return;
      let m: any;
      try { m = JSON.parse(new TextDecoder().decode(payload)); } catch { return; }
      if (!m || !m.type) return;
      const from: string = p.name || 'Guest';

      if (m.type === 'mute') {
        /* Only obey the host. Host identities start with "h-" and cannot be faked by guests. */
        const fromHost = String(p.identity).indexOf('h-') === 0;
        if (!fromHost || host) return;
        const mine = room.localParticipant.identity;
        if (m.all === true || m.to === mine) {
          Promise.resolve(room.localParticipant.setMicrophoneEnabled(false))
            .then(() => syncLocal())
            .catch(() => {});
          h.current.onMuted?.();
        }
        return;
      }

      if (typeof m.type === 'string' && m.type.indexOf('t:') === 0) {
        h.current.onCustom?.({ id: String(p.identity), name: from, host: String(p.identity).indexOf('h-') === 0 }, m);
        return;
      }

      if (m.type === 'chat') {
        const msg: ChatMsg = { id: String(m.msgId), from, text: String(m.text).slice(0, 2000), me: false };
        setMessages((prev) => prev.concat([msg]));
        h.current.onChat?.(msg);
      } else if (m.type === 'react') {
        h.current.onReaction?.(from, String(m.emoji).slice(0, 8));
      } else if (m.type === 'hand') {
        if (m.on) hands.add(p.identity); else hands.delete(p.identity);
        h.current.onHand?.(from, !!m.on);
        refresh();
      }
    };
    const onDisc = (reason?: any) => {
      if (dead || leavingRef.current) return;
      terminal = true;
      const DR = lk && lk.DisconnectReason;
      if (DR && reason === DR.PARTICIPANT_REMOVED) {
        /* Removed while waiting = denied. Removed while inside = removed by the host. */
        setStatus(admittedRef.current ? 'removed' : 'denied');
        return;
      }
      setStatus(admittedRef.current ? 'error' : 'denied');
    };

    (async () => {
      setStatus('connecting');
      let res: any;
      try {
        const r = await fetch(`${TOKEN_BASE}/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, name: myName, hostKey: hostKey || undefined }),
        });
        if (!r.ok) throw new Error('token');
        res = await r.json();
      } catch {
        if (!dead) setStatus('error');
        return;
      }
      if (dead) return;

      lk = await import('livekit-client');
      if (dead) return;

      host = !!res.host;
      admittedRef.current = host;
      setIsHost(host);

      room = new lk.Room({
        adaptiveStream: true,
        dynacast: true,
        videoCaptureDefaults: { resolution: lk.VideoPresets.h540.resolution },
        publishDefaults: { simulcast: true },
      });
      roomRef.current = room;

      const R = lk.RoomEvent;
      room
        .on(R.ParticipantConnected, refresh)
        .on(R.ParticipantDisconnected, refresh)
        .on(R.TrackPublished, refresh)
        .on(R.TrackUnpublished, refresh)
        .on(R.TrackSubscribed, onSub)
        .on(R.ConnectionQualityChanged, (q: any, p: any) => {
          if (p && room && p.identity === room.localParticipant.identity) setQuality(String(q));
        })
        .on(R.TrackUnsubscribed, onUnsub)
        .on(R.TrackMuted, () => { refresh(); syncLocal(); })
        .on(R.TrackUnmuted, () => { refresh(); syncLocal(); })
        .on(R.LocalTrackPublished, syncLocal)
        .on(R.LocalTrackUnpublished, syncLocal)
        .on(R.ParticipantPermissionsChanged, onPerm)
        .on(R.DataReceived, onData)
        .on(R.AudioPlaybackStatusChanged, () => setAudioBlocked(!room.canPlaybackAudio))
        .on(R.Disconnected, onDisc);

      actions.current = {
        admit: (id: string) => {
          hidden.add(id);
          setKnockers((prev) => prev.filter((k) => k.id !== id));
          post('admit', { code, hostKey, identity: id }).then((ok) => {
            if (!ok) { hidden.delete(id); refresh(); }
          });
        },
        deny: (id: string) => {
          hidden.add(id);
          setKnockers((prev) => prev.filter((k) => k.id !== id));
          post('remove', { code, hostKey, identity: id });
        },
        admitAll: () => {
          room.remoteParticipants.forEach((p: any) => {
            if (isWaiting(p) && !hidden.has(p.identity)) actions.current.admit(p.identity);
          });
        },
        remove: (id: string) => {
          post('remove', { code, hostKey, identity: id });
        },
        /* Data saver: stop or resume downloading cameras (screen shares stay on). */
        applyAudioOnly: (on: boolean) => {
          room.remoteParticipants.forEach((p: any) => {
            if (isWaiting(p) || !p.trackPublications) return;
            p.trackPublications.forEach((pub: any) => {
              if (pub && pub.source === lk.Track.Source.Camera && typeof pub.setSubscribed === 'function') pub.setSubscribed(!on);
            });
          });
          if (on && room.localParticipant.isCameraEnabled) {
            Promise.resolve(room.localParticipant.setCameraEnabled(false)).then(syncLocal).catch(() => {});
          }
          refresh();
        },
        /* End for everyone: remove every guest, including people still waiting. */
        removeAll: async () => {
          const ids: string[] = [];
          room.remoteParticipants.forEach((p: any) => {
            if (String(p.identity).indexOf('g-') === 0) ids.push(p.identity);
          });
          await Promise.all(ids.map((id) => post('remove', { code, hostKey, identity: id })));
        },
      };

      try {
        await room.connect(res.url, res.token, { autoSubscribe: true });
      } catch {
        if (!dead) setStatus('error');
        return;
      }
      if (dead) { try { room.disconnect(); } catch {} return; }

      setAudioBlocked(!room.canPlaybackAudio);
      setMyId(String(room.localParticipant.identity || ''));
      if (host) {
        setStatus('connected');
        startMedia();
      } else {
        setStatus('nohost');
        poll = setInterval(checkAdmission, 1500);
        checkAdmission();
      }
      refresh();
    })();

    return () => {
      dead = true;
      if (poll) clearInterval(poll);
      try { if (room) room.disconnect(); } catch {}
      roomRef.current = null;
      admittedRef.current = false;
      document.querySelectorAll('[data-bg-audio]').forEach((el) => el.remove());
      setPeers([]);
      setKnockers([]);
      setLocalCam(null);
      setLocalScreen(null);
      setStatus('idle');
    };
  }, [code, name, enabled, hostKey, lowBandwidth]);

  const toggleMic = useCallback(async () => {
    const r = roomRef.current;
    if (!r || !admittedRef.current) return;
    try { await r.localParticipant.setMicrophoneEnabled(!r.localParticipant.isMicrophoneEnabled); } catch {}
    syncRef.current();
  }, []);

  const toggleCam = useCallback(async () => {
    const r = roomRef.current;
    if (!r || !admittedRef.current) return;
    try { await r.localParticipant.setCameraEnabled(!r.localParticipant.isCameraEnabled); } catch {}
    syncRef.current();
  }, []);

  const startShare = useCallback(async () => {
    const r = roomRef.current;
    if (!r || !admittedRef.current) return;
    try {
      await r.localParticipant.setScreenShareEnabled(true, {
        audio: false,
        resolution: { width: 1280, height: 720, frameRate: lowRef.current ? 8 : 15 },
      });
    } catch {}
    syncRef.current();
  }, []);

  const stopShare = useCallback(async () => {
    const r = roomRef.current;
    if (!r) return;
    try { await r.localParticipant.setScreenShareEnabled(false); } catch {}
    syncRef.current();
  }, []);

  /* Present something that is not a screen capture (photos, camera) as the shared screen */
  const shareCustom = useCallback(async (track: MediaStreamTrack, onEnded?: () => void) => {
    const r = roomRef.current;
    if (!r || !admittedRef.current) return false;
    try {
      const lk = await import('livekit-client');
      const local = new lk.LocalVideoTrack(track);
      await r.localParticipant.publishTrack(local, {
        source: lk.Track.Source.ScreenShare,
        name: 'screen_share',
      });
      track.addEventListener('ended', () => { if (onEnded) onEnded(); });
      syncRef.current();
      return true;
    } catch {
      return false;
    }
  }, []);

  const unshareCustom = useCallback(async () => {
    const r = roomRef.current;
    if (!r) return;
    try {
      const lk = await import('livekit-client');
      const pub = r.localParticipant.getTrackPublication(lk.Track.Source.ScreenShare);
      if (pub && pub.track) await r.localParticipant.unpublishTrack(pub.track, true);
    } catch {}
    syncRef.current();
  }, []);

  const sendChat = useCallback((text: string) => {
    const msgId = Math.random().toString(36).slice(2) + Date.now().toString(36);
    setMessages((prev) => prev.concat([{ id: msgId, from: name ?? 'Me', text, me: true }]));
    sendData({ type: 'chat', msgId, text });
  }, [name, sendData]);

  const sendReaction = useCallback((emoji: string) => {
    sendData({ type: 'react', emoji });
  }, [sendData]);

  const setHand = useCallback((on: boolean) => {
    handRef.current = on;
    sendData({ type: 'hand', on });
  }, [sendData]);

  const setAudioOnly = useCallback((on: boolean) => {
    audioOnlyRef.current = on;
    setAudioOnlyState(on);
    actions.current.applyAudioOnly(on);
  }, []);

  /** Data used by this call so far, in bytes (adds up every track, including ones that have stopped). */
  const getUsage = useCallback(async () => {
    const r = roomRef.current;
    const seen = usageRef.current;
    if (r) {
      const tracks: any[] = [];
      r.localParticipant.trackPublications.forEach((pub: any) => { if (pub.track) tracks.push(pub.track); });
      r.remoteParticipants.forEach((p: any) => p.trackPublications.forEach((pub: any) => { if (pub.track) tracks.push(pub.track); }));
      await Promise.all(tracks.map(async (t) => {
        if (typeof t.getRTCStatsReport !== 'function') return;
        try {
          const report: RTCStatsReport | undefined = await t.getRTCStatsReport();
          report?.forEach((s: any) => {
            if (s.type !== 'outbound-rtp' && s.type !== 'inbound-rtp') return;
            const key = `${t.sid || t.mediaStreamTrack?.id}:${s.id}`;
            const prev = seen.get(key) ?? { sent: 0, received: 0 };
            seen.set(key, {
              sent: Math.max(prev.sent, Number(s.bytesSent) || 0),
              received: Math.max(prev.received, Number(s.bytesReceived) || 0),
            });
          });
        } catch {}
      }));
    }
    let sent = 0, received = 0;
    seen.forEach((v) => { sent += v.sent; received += v.received; });
    return { sent, received };
  }, []);

  /* Send a meeting-tool message to everyone who has been let in. */
  const sendMessage = useCallback((msg: any) => { sendData(msg); }, [sendData]);

  /* Send a message to one person only (used to hand a co-host the host key). */
  const sendTo = useCallback((identity: string, msg: any) => {
    const r = roomRef.current;
    if (!r || !admittedRef.current) return;
    try {
      const p = r.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(msg)), { reliable: true, destinationIdentities: [identity] });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }, []);

  const admit = useCallback((id: string) => actions.current.admit(id), []);
  const deny = useCallback((id: string) => actions.current.deny(id), []);
  const admitAll = useCallback(() => actions.current.admitAll(), []);
  const setAutoAdmit = useCallback((on: boolean) => {
    autoRef.current = on;
    if (on) actions.current.admitAll();
  }, []);

  /* Host tools */
  const muteOne = useCallback((id: string) => { sendData({ type: 'mute', to: id }); }, [sendData]);
  const muteAll = useCallback(() => { sendData({ type: 'mute', all: true }); }, [sendData]);
  const removePeer = useCallback((id: string) => actions.current.remove(id), []);
  const removeEveryone = useCallback(() => actions.current.removeAll(), []);

  const enableAudio = useCallback(() => {
    const r = roomRef.current;
    if (!r) return;
    try {
      const p = r.startAudio();
      if (p && typeof p.then === 'function') p.then(() => setAudioBlocked(false)).catch(() => {});
    } catch {}
  }, []);

  const leave = useCallback(() => {
    leavingRef.current = true;
    try { if (roomRef.current) roomRef.current.disconnect(); } catch {}
  }, []);

  return {
    status, isHost, peers, knockers, messages,
    localCam, localScreen, micOn, camOn, surface, audioBlocked,
    toggleMic, toggleCam, startShare, stopShare,
    sendChat, sendReaction, setHand,
    admit, deny, admitAll, setAutoAdmit, enableAudio, leave,
    muteOne, muteAll, removePeer, removeEveryone, shareCustom, unshareCustom,
    sendMessage, sendTo, myId,
    audioOnly, setAudioOnly, quality, getUsage,
  };
}
