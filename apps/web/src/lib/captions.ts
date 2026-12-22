'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/*
  Live captions. The host turns them on for the meeting. Then each person's own browser turns
  their own speech into text (only while their microphone is on) and shares the text with everyone.
  Uses the browser's built-in speech recognition (Chrome and Edge; Safari partly).
*/

export type CaptionLine = { id: string; name: string; text: string; at: number; mine: boolean };
type From = { id: string; name: string; host: boolean };

const SHOW_FOR_MS = 7000;

function Recognition(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export function captionsSupported() {
  return !!Recognition();
}

export function useCaptions(opts: { isHost: boolean; myName: string; micOn: boolean; send: (m: any) => void; onEvent?: (t: string, vars?: Record<string, string>) => void }) {
  const { isHost, myName, micOn, send } = opts;
  const [on, setOn] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [lines, setLines] = useState<CaptionLine[]>([]);
  const ref = useRef({ on, isHost, onEvent: opts.onEvent });
  ref.current = { on, isHost, onEvent: opts.onEvent };

  const upsert = useCallback((line: CaptionLine) => {
    setLines((list) => list.filter((l) => l.id !== line.id).concat([line]).slice(-6));
  }, []);

  /* Fade old lines out */
  useEffect(() => {
    if (!lines.length) return;
    const t = setInterval(() => setLines((list) => list.filter((l) => Date.now() - l.at < SHOW_FOR_MS)), 1000);
    return () => clearInterval(t);
  }, [lines.length]);

  /* Turn my own speech into text while captions are on and my mic is on */
  useEffect(() => {
    const R = Recognition();
    if (!on || !micOn || !R) return;
    let stopped = false;
    let lastSent = 0;
    const rec = new R();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';

    rec.onresult = (e: any) => {
      let text = '';
      let final = false;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
        if (e.results[i].isFinal) final = true;
      }
      text = text.trim().slice(-160);
      if (!text) return;
      upsert({ id: 'me', name: 'You', text, at: Date.now(), mine: true });
      const now = Date.now();
      if (final || now - lastSent > 350) {
        lastSent = now;
        send({ type: 't:cap', text, final });
      }
    };
    rec.onerror = (e: any) => {
      if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) {
        stopped = true;
        ref.current.onEvent?.('Captions could not use your microphone');
      }
    };
    // Recognition stops by itself after silence; keep it going while captions are on.
    rec.onend = () => { if (!stopped) { try { rec.start(); } catch {} } };
    try { rec.start(); } catch {}
    return () => { stopped = true; try { rec.stop(); } catch {} };
  }, [on, micOn, send, upsert]);

  /** Host: turn captions on or off for everyone. */
  const setMeetingCaptions = useCallback((value: boolean) => {
    setOn(value);
    if (value) setHidden(false);
    send({ type: 't:captions', on: value });
  }, [send]);

  /** Host: tell someone who just joined whether captions are on. */
  const syncLateJoiner = useCallback(() => {
    if (!ref.current.isHost || !ref.current.on) return;
    setTimeout(() => send({ type: 't:captions', on: true }), 1300);
  }, [send]);

  const handle = useCallback((from: From, m: any) => {
    if (m.type === 't:captions') {
      if (!from.host) return;
      const value = !!m.on;
      if (value !== ref.current.on) {
        setOn(value);
        if (value) setHidden(false);
        ref.current.onEvent?.(value ? 'Captions are on. Your browser turns your speech into text while your mic is on.' : 'Captions are off');
      }
      if (!value) setLines([]);
      return;
    }
    if (m.type === 't:cap') {
      if (!ref.current.on) return;
      const text = String(m.text ?? '').slice(-160).trim();
      if (!text) return;
      upsert({ id: from.id, name: from.name, text, at: Date.now(), mine: false });
    }
  }, [upsert]);

  return { on, hidden, setHidden, lines, supported: captionsSupported(), setMeetingCaptions, syncLateJoiner, handle, myName };
}
