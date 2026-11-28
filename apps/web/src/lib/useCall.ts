'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Participant = {
  id: string;
  name: string;
  host: boolean;
  presenting: boolean;
  hand: boolean;
  cam: MediaStream | null;
  screen: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
};
export type Knocker = { id: string; name: string };
export type ChatMsg = { id: string; from: string; text: string; me: boolean };
export type CallStatus =
  | 'idle' | 'connecting' | 'nohost' | 'waiting' | 'denied' | 'admitted' | 'connected' | 'error';
type Handlers = {
  onJoin?: (name: string) => void;
  onLeave?: (name: string) => void;
  onChat?: (m: ChatMsg) => void;
  onPresent?: (name: string, on: boolean) => void;
  onReaction?: (name: string, emoji: string) => void;
  onHand?: (name: string, on: boolean) => void;
  onKnock?: (name: string) => void;
};

let silent: MediaStream | null = null;
function silentStream(): MediaStream {
  if (!silent) {
    const AC: any = (window as any).AudioContext || (window as any).webkitAudioContext;
    silent = new AC().createMediaStreamDestination().stream as MediaStream;
  }
  return silent as MediaStream;
}

async function getIceServers(): Promise<any[]> {
  const base: any[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const app = process.env.NEXT_PUBLIC_METERED_APP;
  const key = process.env.NEXT_PUBLIC_METERED_KEY;
  if (!app || !key) return base;
  try {
    const r = await fetch(`https://${app}.metered.live/api/v1/turn/credentials?apiKey=${key}`);
    if (r.ok) {
      const turn = await r.json();
      if (Array.isArray(turn)) return base.concat(turn);
    }
  } catch {}
  return base;
}

/*
  Calls between devices (mesh) using the PeerJS cloud for signalling.

  Waiting room:
  - The host owns a "door" peer (brigether-CODE-host). Guests knock on it.
  - The host admits a guest: everyone already inside is told to trust that guest,
    and the guest receives the list of people to connect to.
  - Members only accept connections from trusted peers. A stranger is held for a
    few seconds, then dropped, unless the host vouches for them.
  This is a courtesy gate. A real server is needed for strict enforcement.
*/
export function useCall(
  code: string,
  name: string | null,
  enabled: boolean,
  mediaDone: boolean,
  localStream: MediaStream | null,
  isHost: boolean,
  handlers: Handlers,
) {
  const [peers, setPeers] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [knockers, setKnockers] = useState<Knocker[]>([]);
  const [status, setStatus] = useState<CallStatus>('idle');

  const peersRef = useRef<Map<string, Participant>>(new Map());
  const connsRef = useRef<Map<string, any>>(new Map());
  const localRef = useRef<MediaStream | null>(localStream);
  const mediaDoneRef = useRef(mediaDone);
  const screenRef = useRef<MediaStream | null>(null);
  const screenCalls = useRef<any[]>([]);
  const stateRef = useRef({ mic: true, cam: true, hand: false });
  const autoRef = useRef(false);
  const callScreenRef = useRef<(id: string) => void>(() => {});
  const actions = useRef({
    admit: (_id: string) => {},
    deny: (_id: string) => {},
    admitAll: () => {},
    auto: (_on: boolean) => {},
  });
  const h = useRef(handlers);
  localRef.current = localStream;
  mediaDoneRef.current = mediaDone;
  h.current = handlers;

  const sync = useCallback(() => {
    setPeers(Array.from(peersRef.current.values()));
  }, []);

  const broadcast = useCallback((msg: any) => {
    connsRef.current.forEach((c) => {
      try { if (c.open) c.send(msg); } catch {}
    });
  }, []);

  useEffect(() => {
    if (!code || !name || !enabled) return;
    const myName: string = name;
    const iAmHost = isHost;
    let dead = false;
    let main: any = null;
    let door: any = null;
    let dir: any = null;
    let dirHolder = '';
    let hostMainId = '';
    let admittedFlag = false;
    let PeerCtor: any = null;
    let iceServers: any[] = [];
    const j: { fail: (() => void) | null; target: string } = { fail: null, target: '' };
    const pending = new Set<string>();
    const announced = new Set<string>();
    const answered = new Set<string>();
    const trusted = new Set<string>();
    const held = new Map<string, { conns: any[]; calls: any[]; buf: any[] }>();
    const knockMap = new Map<string, { name: string; conn: any }>();
    const doorId = `brigether-${code.toLowerCase()}-host`;
    const hubId = `brigether-${code.toLowerCase()}`;

    const isTrusted = (id: string) => trusted.has(id) || (!!hostMainId && id === hostMainId);

    const waitMedia = async () => {
      for (let i = 0; i < 120 && !dead && !mediaDoneRef.current; i++) {
        await new Promise((r) => setTimeout(r, 150));
      }
    };

    const refreshKnockers = () => {
      const list: Knocker[] = [];
      knockMap.forEach((v, id) => list.push({ id, name: v.name }));
      setKnockers(list);
    };

    const upsert = (id: string, patch: Partial<Participant>) => {
      const cur: Participant = peersRef.current.get(id) ?? {
        id, name: 'Guest', host: false, presenting: false, hand: false,
        cam: null, screen: null, micOn: true, camOn: true,
      };
      peersRef.current.set(id, { ...cur, ...patch });
      sync();
    };

    const drop = (id: string) => {
      connsRef.current.delete(id);
      pending.delete(id);
      const p = peersRef.current.get(id);
      peersRef.current.delete(id);
      sync();
      if (p && announced.has(id)) {
        announced.delete(id);
        h.current.onLeave?.(p.name);
      }
      if (id === dirHolder) {
        dirHolder = '';
        claimLater(0);
      }
    };

    /* ---------- directory (used when the host comes back) ---------- */
    const claimLater = (n: number) => {
      setTimeout(async () => {
        if (dead || dir || dirHolder || n > 4) return;
        const ok = await tryClaim();
        if (!ok && !dead && !dirHolder) claimLater(n + 1);
      }, n === 0 ? 400 + Math.random() * 1200 : 2000);
    };

    const tryClaim = () =>
      new Promise<boolean>((resolve) => {
        let settled = false;
        const d = new PeerCtor(hubId, { config: { iceServers } });
        d.on('open', () => {
          if (settled) return;
          settled = true;
          if (dead) { try { d.destroy(); } catch {} resolve(false); return; }
          dir = d;
          d.on('connection', (c: any) => {
            c.on('data', (m: any) => {
              if (!m || m.type !== 'join') return;
              const ids = new Set<string>();
              ids.add(main.id);
              connsRef.current.forEach((_c, id) => ids.add(id));
              answered.forEach((id) => ids.add(id));
              ids.delete(c.peer);
              answered.add(c.peer);
              c.send({ type: 'peers', ids: Array.from(ids) });
            });
          });
          broadcast({ type: 'dir' });
          resolve(true);
        });
        d.on('error', () => {
          if (settled) return;
          settled = true;
          try { d.destroy(); } catch {}
          resolve(false);
        });
      });

    /* ---------- media and data connections ---------- */
    const wireCall = (call: any) => {
      call.on('stream', (s: MediaStream) => {
        const kind = call.metadata && call.metadata.kind;
        upsert(call.peer, kind === 'screen' ? { screen: s } : { cam: s });
      });
    };

    const callCam = async (id: string) => {
      await waitMedia();
      if (dead) return;
      try {
        const call = main.call(id, localRef.current ?? silentStream(), { metadata: { kind: 'cam' } });
        wireCall(call);
      } catch {}
    };

    const callScreen = (id: string) => {
      const s = screenRef.current;
      if (!s) return;
      try {
        const call = main.call(id, s, { metadata: { kind: 'screen' } });
        screenCalls.current.push(call);
      } catch {}
    };
    callScreenRef.current = callScreen;

    const answerCall = async (call: any) => {
      await waitMedia();
      if (dead) return;
      const kind = call.metadata && call.metadata.kind;
      if (kind === 'screen') call.answer();
      else call.answer(localRef.current ?? silentStream());
      wireCall(call);
    };

    const handle = (id: string, m: any) => {
      if (!m || !m.type) return;
      if (m.type === 'hello') {
        const nm = String(m.name || 'Guest').slice(0, 60);
        upsert(id, {
          name: nm,
          host: !!hostMainId && id === hostMainId,
          presenting: !!m.presenting,
          hand: !!m.hand,
          micOn: m.mic !== false,
          camOn: m.cam !== false,
        });
        if (m.dir) dirHolder = id;
        if (!announced.has(id)) {
          announced.add(id);
          h.current.onJoin?.(nm);
        }
      } else if (m.type === 'allow') {
        if (!iAmHost && hostMainId && id === hostMainId) {
          const gid = String(m.id);
          trusted.add(gid);
          release(gid, true);
        }
      } else if (m.type === 'dir') {
        dirHolder = id;
      } else if (m.type === 'state') {
        upsert(id, { micOn: m.mic !== false, camOn: m.cam !== false });
      } else if (m.type === 'hand') {
        const nm = peersRef.current.get(id)?.name ?? 'Someone';
        upsert(id, { hand: !!m.on });
        h.current.onHand?.(nm, !!m.on);
      } else if (m.type === 'present') {
        const nm = peersRef.current.get(id)?.name ?? 'Someone';
        upsert(id, m.on ? { presenting: true } : { presenting: false, screen: null });
        h.current.onPresent?.(nm, !!m.on);
      } else if (m.type === 'react') {
        const who = peersRef.current.get(id)?.name ?? 'Someone';
        h.current.onReaction?.(who, String(m.emoji).slice(0, 8));
      } else if (m.type === 'chat') {
        const msg: ChatMsg = {
          id: String(m.msgId),
          from: String(m.name || 'Guest').slice(0, 60),
          text: String(m.text).slice(0, 2000),
          me: false,
        };
        setMessages((prev) => prev.concat([msg]));
        h.current.onChat?.(msg);
      }
    };

    const wireConn = (conn: any) => {
      const id = conn.peer;
      const start = () => {
        pending.delete(id);
        connsRef.current.set(id, conn);
        conn.send({
          type: 'hello',
          name: myName,
          presenting: !!screenRef.current,
          mic: stateRef.current.mic,
          cam: stateRef.current.cam,
          hand: stateRef.current.hand,
          dir: !!dir,
        });
        if (screenRef.current) callScreen(id);
      };
      if (conn.open) start();
      else conn.on('open', start);
      conn.on('data', (m: any) => handle(id, m));
      conn.on('close', () => drop(id));
      conn.on('error', () => drop(id));
    };

    const connectTo = (id: string) => {
      if (!id || id === main.id || connsRef.current.has(id) || pending.has(id)) return;
      pending.add(id);
      setTimeout(() => pending.delete(id), 10000);
      trusted.add(id);
      const conn = main.connect(id, { reliable: true });
      wireConn(conn);
      const go = () => { callCam(id); };
      if (conn.open) go();
      else conn.on('open', go);
    };

    /* ---------- trust: strangers wait until the host vouches for them ---------- */
    const release = (id: string, ok: boolean) => {
      const e = held.get(id);
      if (!e) return;
      held.delete(id);
      if (ok) {
        trusted.add(id);
        e.conns.forEach((c) => wireConn(c));
        e.buf.forEach((m) => handle(id, m));
        e.calls.forEach((c) => answerCall(c));
      } else {
        e.conns.forEach((c) => { try { c.close(); } catch {} });
        e.calls.forEach((c) => { try { c.close(); } catch {} });
      }
    };

    const verifyHost = (id: string) => {
      if (iAmHost || !main) return;
      let c: any;
      try { c = main.connect(doorId, { reliable: true }); } catch { return; }
      const stop = setTimeout(() => { try { c.close(); } catch {} }, 4000);
      c.on('open', () => c.send({ type: 'whois' }));
      c.on('data', (m: any) => {
        if (!m || m.type !== 'iam') return;
        clearTimeout(stop);
        hostMainId = String(m.id);
        if (peersRef.current.has(hostMainId)) upsert(hostMainId, { host: true });
        if (hostMainId === id) release(id, true);
        try { c.close(); } catch {}
      });
      c.on('error', () => {});
    };

    const hold = (id: string) => {
      let e = held.get(id);
      if (!e) {
        e = { conns: [], calls: [], buf: [] };
        held.set(id, e);
        setTimeout(() => release(id, false), 7500);
        [0, 2500, 5000].forEach((ms) => {
          setTimeout(() => { if (held.has(id)) verifyHost(id); }, ms);
        });
      }
      return e;
    };

    /* ---------- host: the door ---------- */
    const admit = (id: string) => {
      const k = knockMap.get(id);
      if (!k) return;
      knockMap.delete(id);
      refreshKnockers();
      trusted.add(id);
      broadcast({ type: 'allow', id });
      const ids: string[] = [main.id].concat(Array.from(connsRef.current.keys()));
      setTimeout(() => {
        try { k.conn.send({ type: 'admit', host: main.id, ids }); } catch {}
        setTimeout(() => { try { k.conn.close(); } catch {} }, 1500);
      }, 300);
    };

    const deny = (id: string) => {
      const k = knockMap.get(id);
      if (!k) return;
      knockMap.delete(id);
      refreshKnockers();
      try { k.conn.send({ type: 'deny' }); } catch {}
      setTimeout(() => { try { k.conn.close(); } catch {} }, 800);
    };

    const admitAll = () => {
      Array.from(knockMap.keys()).forEach((id) => admit(id));
    };

    actions.current = {
      admit,
      deny,
      admitAll,
      auto: (on: boolean) => { autoRef.current = on; if (on) admitAll(); },
    };

    const startDoor = (attempt: number) => {
      if (dead) return;
      const d = new PeerCtor(doorId, { config: { iceServers } });
      d.on('open', () => {
        if (dead) { try { d.destroy(); } catch {} return; }
        door = d;
      });
      d.on('connection', (c: any) => {
        c.on('data', (m: any) => {
          if (!m) return;
          if (m.type === 'whois') {
            try { c.send({ type: 'iam', id: main.id }); } catch {}
          } else if (m.type === 'knock') {
            const nm = String(m.name || 'Guest').slice(0, 60);
            knockMap.set(c.peer, { name: nm, conn: c });
            refreshKnockers();
            if (autoRef.current) admit(c.peer);
            else h.current.onKnock?.(nm);
          }
        });
        c.on('close', () => {
          const k = knockMap.get(c.peer);
          if (k && k.conn === c) {
            knockMap.delete(c.peer);
            refreshKnockers();
          }
        });
      });
      d.on('error', (e: any) => {
        if (e && e.type === 'unavailable-id') {
          try { d.destroy(); } catch {}
          if (attempt < 15) setTimeout(() => startDoor(attempt + 1), 2500);
        }
      });
    };

    /* ---------- host: join the directory (finds people if the host comes back) ---------- */
    const joinHub = async (attempt: number) => {
      if (dead) return;
      const claimed = await tryClaim();
      if (dead) return;
      if (claimed) { setStatus('connected'); return; }

      let done = false;
      let timer: any = null;
      const retry = () => {
        if (done) return;
        done = true;
        j.fail = null;
        j.target = '';
        clearTimeout(timer);
        if (attempt < 4) setTimeout(() => joinHub(attempt + 1), 1500);
        else setStatus('error');
      };
      j.fail = retry;
      j.target = hubId;
      timer = setTimeout(retry, 7000);

      const c = main.connect(hubId, { reliable: true });
      c.on('open', () => c.send({ type: 'join' }));
      c.on('data', (m: any) => {
        if (done || !m || m.type !== 'peers') return;
        done = true;
        j.fail = null;
        j.target = '';
        clearTimeout(timer);
        (m.ids as string[]).forEach(connectTo);
        setStatus('connected');
        try { c.close(); } catch {}
      });
      c.on('error', retry);
    };

    /* ---------- guest: knock and wait ---------- */
    const proceed = async (ids: string[]) => {
      await waitMedia();
      if (dead) return;
      ids.forEach(connectTo);
      setStatus('connected');
      claimLater(0);
    };

    const knockLoop = () => {
      if (dead || admittedFlag) return;
      let settled = false;
      let finished = false;
      let timer: any = null;
      let c: any;
      try { c = main.connect(doorId, { reliable: true }); }
      catch { setTimeout(knockLoop, 3000); return; }

      const again = (ms: number) => {
        if (settled || finished || dead) return;
        settled = true;
        j.fail = null;
        j.target = '';
        clearTimeout(timer);
        try { c.close(); } catch {}
        setStatus('nohost');
        setTimeout(knockLoop, ms);
      };
      timer = setTimeout(() => again(3000), 8000);
      j.fail = () => again(3000);
      j.target = doorId;

      c.on('open', () => {
        clearTimeout(timer);
        j.fail = null;
        j.target = '';
        c.send({ type: 'knock', name: myName });
        setStatus('waiting');
      });
      c.on('data', (m: any) => {
        if (!m || finished) return;
        if (m.type === 'admit') {
          finished = true;
          admittedFlag = true;
          hostMainId = String(m.host || '');
          if (hostMainId) trusted.add(hostMainId);
          const ids: string[] = Array.isArray(m.ids) ? m.ids.map((x: any) => String(x)) : [];
          ids.forEach((x) => trusted.add(x));
          setStatus('admitted');
          proceed(ids);
        } else if (m.type === 'deny') {
          finished = true;
          setStatus('denied');
        }
      });
      c.on('close', () => { if (!finished) again(2500); });
      c.on('error', () => { if (!finished) again(3000); });
    };

    const leaveNow = () => {
      try { if (main) main.destroy(); } catch {}
      try { if (door) door.destroy(); } catch {}
      try { if (dir) dir.destroy(); } catch {}
    };
    window.addEventListener('pagehide', leaveNow);

    (async () => {
      setStatus('connecting');
      const mod: any = await import('peerjs');
      if (dead) return;
      PeerCtor = mod.Peer || mod.default;
      iceServers = await getIceServers();
      if (dead) return;

      main = new PeerCtor(undefined, { config: { iceServers } });
      main.on('error', (e: any) => {
        const t = e && e.type;
        if (t === 'peer-unavailable') {
          if (j.fail && (!j.target || String(e.message || '').indexOf(j.target) >= 0)) j.fail();
        } else if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') {
          setStatus('error');
        }
      });
      main.on('call', (call: any) => {
        if (isTrusted(call.peer)) answerCall(call);
        else hold(call.peer).calls.push(call);
      });
      main.on('connection', (conn: any) => {
        if (isTrusted(conn.peer)) { wireConn(conn); return; }
        const e = hold(conn.peer);
        e.conns.push(conn);
        conn.on('data', (m: any) => { if (held.get(conn.peer) === e) e.buf.push(m); });
      });
      main.on('open', () => {
        if (iAmHost) { startDoor(0); joinHub(0); }
        else knockLoop();
      });
    })();

    return () => {
      dead = true;
      window.removeEventListener('pagehide', leaveNow);
      connsRef.current.forEach((c) => { try { c.close(); } catch {} });
      connsRef.current.clear();
      knockMap.forEach((k) => { try { k.conn.close(); } catch {} });
      held.forEach((e) => {
        e.conns.forEach((c) => { try { c.close(); } catch {} });
        e.calls.forEach((c) => { try { c.close(); } catch {} });
      });
      screenCalls.current.forEach((c) => { try { c.close(); } catch {} });
      screenCalls.current = [];
      try { if (dir) dir.destroy(); } catch {}
      try { if (door) door.destroy(); } catch {}
      try { if (main) main.destroy(); } catch {}
      peersRef.current.clear();
      setPeers([]);
      setKnockers([]);
      setStatus('idle');
    };
  }, [code, name, enabled, isHost, sync, broadcast]);

  const sendChat = useCallback((text: string) => {
    const msgId = Math.random().toString(36).slice(2) + Date.now().toString(36);
    setMessages((prev) => prev.concat([{ id: msgId, from: name ?? 'Me', text, me: true }]));
    broadcast({ type: 'chat', msgId, name, text });
  }, [name, broadcast]);

  const sendReaction = useCallback((emoji: string) => {
    broadcast({ type: 'react', emoji });
  }, [broadcast]);

  const shareScreen = useCallback((s: MediaStream | null) => {
    screenRef.current = s;
    screenCalls.current.forEach((c) => { try { c.close(); } catch {} });
    screenCalls.current = [];
    broadcast({ type: 'present', on: !!s });
    if (s) connsRef.current.forEach((_c, id) => callScreenRef.current(id));
  }, [broadcast]);

  const setMedia = useCallback((mic: boolean, cam: boolean) => {
    stateRef.current = { ...stateRef.current, mic, cam };
    broadcast({ type: 'state', mic, cam });
  }, [broadcast]);

  const setHand = useCallback((on: boolean) => {
    stateRef.current = { ...stateRef.current, hand: on };
    broadcast({ type: 'hand', on });
  }, [broadcast]);

  const admit = useCallback((id: string) => actions.current.admit(id), []);
  const deny = useCallback((id: string) => actions.current.deny(id), []);
  const admitAll = useCallback(() => actions.current.admitAll(), []);
  const setAutoAdmit = useCallback((on: boolean) => actions.current.auto(on), []);

  return {
    peers, messages, status, knockers,
    sendChat, sendReaction, shareScreen, setMedia, setHand,
    admit, deny, admitAll, setAutoAdmit,
  };
}