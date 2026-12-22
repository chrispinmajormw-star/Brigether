'use client';
import { useCallback, useRef, useState } from 'react';
import type { AgendaItem } from './api';

/*
  Polls, Q&A and the recording notice, shared over LiveKit data messages.
  Only messages from a host identity ("h-...") can start/end polls, answer questions or announce recording.
*/

export type PollView = {
  id: string;
  question: string;
  options: string[];
  open: boolean;
  /** option index this person picked */
  mine?: number;
  /** counts per option: always known by the host, shown to others only if the host shares them */
  counts?: number[];
  /** host only: who picked what (participant id -> option) */
  votes?: Record<string, { option: number; name: string }>;
  shared?: boolean;
};

export type Question = {
  id: string;
  text: string;
  author: string | null; // null = anonymous
  authorId: string;
  votes: string[]; // participant ids who upvoted
  answered: boolean;
  at: number;
};

type From = { id: string; name: string; host: boolean };

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const countsOf = (p: PollView) => {
  const c = p.options.map(() => 0);
  Object.values(p.votes ?? {}).forEach((v) => { if (c[v.option] !== undefined) c[v.option]++; });
  return c;
};

export function useMeetingTools(opts: {
  isHost: boolean;
  myId: string;
  myName: string;
  send: (msg: any) => void;
  /** English text (translated by the page) with optional {placeholders}. */
  onEvent?: (text: string, vars?: Record<string, string>) => void;
}) {
  const { isHost, myId, myName, send } = opts;
  const [poll, setPoll] = useState<PollView | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [recordingBy, setRecordingBy] = useState<string | null>(null);
  const [unseenQuestions, setUnseenQuestions] = useState(0);
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);

  const ref = useRef({ isHost, myId, poll, questions, recordingBy, agenda, onEvent: opts.onEvent });
  ref.current = { isHost, myId, poll, questions, recordingBy, agenda, onEvent: opts.onEvent };

  const publicPoll = (p: PollView) => ({
    id: p.id, question: p.question, options: p.options, open: p.open, shared: !!p.shared,
    counts: p.shared ? countsOf(p) : undefined,
  });

  /* ---------- host: polls ---------- */
  const startPoll = useCallback((question: string, options: string[]) => {
    const p: PollView = { id: uid(), question: question.slice(0, 200), options: options.map((o) => o.slice(0, 60)).slice(0, 5), open: true, votes: {}, counts: options.map(() => 0) };
    setPoll(p);
    send({ type: 't:poll', poll: publicPoll(p) });
  }, [send]);

  const endPoll = useCallback((share: boolean) => {
    const p = ref.current.poll;
    if (!p) return;
    const done = { ...p, open: false, shared: share, counts: countsOf(p) };
    setPoll(done);
    send({ type: 't:poll-end', id: p.id, shared: share, counts: share ? done.counts : undefined });
  }, [send]);

  const clearPoll = useCallback(() => {
    const p = ref.current.poll;
    setPoll(null);
    if (p && ref.current.isHost) send({ type: 't:poll-clear', id: p.id });
  }, [send]);

  /* ---------- everyone: answer a poll ---------- */
  const vote = useCallback((option: number) => {
    const p = ref.current.poll;
    if (!p || !p.open) return;
    if (ref.current.isHost) {
      const votes = { ...(p.votes ?? {}), [ref.current.myId || 'me']: { option, name: myName || 'You' } };
      const next = { ...p, mine: option, votes };
      setPoll({ ...next, counts: countsOf(next) });
      return;
    }
    setPoll({ ...p, mine: option });
    send({ type: 't:vote', id: p.id, option });
  }, [send, myName]);

  /* ---------- Q&A ---------- */
  const ask = useCallback((text: string, anonymous: boolean) => {
    const q: Question = {
      id: uid(), text: text.trim().slice(0, 300), author: anonymous ? null : (myName || 'Someone'),
      authorId: ref.current.myId, votes: [ref.current.myId], answered: false, at: Date.now(),
    };
    if (!q.text) return;
    setQuestions((list) => list.concat([q]));
    send({ type: 't:qa-ask', q: { id: q.id, text: q.text, author: q.author, at: q.at } });
  }, [send, myName]);

  const upvote = useCallback((qid: string) => {
    const me = ref.current.myId;
    const target = ref.current.questions.find((q) => q.id === qid);
    if (!target) return;
    const on = !target.votes.includes(me);
    setQuestions((list) => list.map((q) => (q.id !== qid ? q
      : { ...q, votes: on ? q.votes.filter((v) => v !== me).concat([me]) : q.votes.filter((v) => v !== me) })));
    send({ type: 't:qa-vote', id: qid, on });
  }, [send]);

  const markAnswered = useCallback((qid: string) => {
    setQuestions((list) => list.map((q) => (q.id === qid ? { ...q, answered: true } : q)));
    send({ type: 't:qa-answer', id: qid });
  }, [send]);

  const dismiss = useCallback((qid: string) => {
    setQuestions((list) => list.filter((q) => q.id !== qid));
    send({ type: 't:qa-dismiss', id: qid });
  }, [send]);

  const seenQuestions = useCallback(() => setUnseenQuestions(0), []);

  /* ---------- host: recording notice ---------- */
  const announceRecording = useCallback((on: boolean) => {
    setRecordingBy(on ? (myName || 'The host') : null);
    send({ type: 't:rec', on, name: myName });
  }, [send, myName]);

  /* ---------- agenda ---------- */
  const loadAgenda = useCallback((items: AgendaItem[]) => { setAgenda(Array.isArray(items) ? items : []); }, []);

  /** Host changes the agenda: everyone in the meeting sees it at once. */
  const updateAgenda = useCallback((items: AgendaItem[]) => {
    setAgenda(items);
    send({ type: 't:agenda', items: items.slice(0, 30) });
  }, [send]);

  /* ---------- host: bring someone who just joined up to date ---------- */
  const syncLateJoiner = useCallback(() => {
    const c = ref.current;
    if (!c.isHost) return;
    setTimeout(() => {
      const r = ref.current;
      send({
        type: 't:sync',
        poll: r.poll ? publicPoll(r.poll) : null,
        questions: r.questions.slice(-40).map((q) => ({ id: q.id, text: q.text, author: q.author, authorId: q.authorId, votes: q.votes.slice(0, 200), answered: q.answered, at: q.at })),
        rec: r.recordingBy ? { on: true, name: r.recordingBy } : null,
        agenda: r.agenda.slice(0, 30),
      });
    }, 1200);
  }, [send]);

  /* ---------- incoming messages ---------- */
  const handle = useCallback((from: From, m: any) => {
    const c = ref.current;
    switch (m.type) {
      case 't:poll':
        if (!from.host || !m.poll) return;
        setPoll({ id: String(m.poll.id), question: String(m.poll.question), options: (m.poll.options ?? []).map(String), open: true });
        c.onEvent?.('{name} started a poll', { name: from.name });
        return;
      case 't:vote': {
        const p = c.poll;
        if (!c.isHost || !p || p.id !== m.id || !p.open) return;
        const option = Number(m.option);
        if (!(option >= 0 && option < p.options.length)) return;
        const next = { ...p, votes: { ...(p.votes ?? {}), [from.id]: { option, name: from.name } } };
        setPoll({ ...next, counts: countsOf(next) });
        return;
      }
      case 't:poll-end':
        if (!from.host) return;
        setPoll((p) => (p && p.id === m.id ? { ...p, open: false, shared: !!m.shared, counts: m.shared ? m.counts : undefined } : p));
        if (m.shared) c.onEvent?.('Poll results are in: open Tools, then Polls');
        return;
      case 't:poll-clear':
        if (!from.host) return;
        setPoll((p) => (p && p.id === m.id ? null : p));
        return;
      case 't:qa-ask': {
        if (!m.q || !m.q.text) return;
        const q: Question = {
          id: String(m.q.id), text: String(m.q.text).slice(0, 300), author: m.q.author ? String(m.q.author).slice(0, 60) : null,
          authorId: from.id, votes: [from.id], answered: false, at: Number(m.q.at) || Date.now(),
        };
        setQuestions((list) => (list.some((x) => x.id === q.id) ? list : list.concat([q])));
        if (c.isHost) setUnseenQuestions((n) => n + 1);
        return;
      }
      case 't:qa-vote':
        setQuestions((list) => list.map((q) => {
          if (q.id !== m.id) return q;
          const has = q.votes.includes(from.id);
          if (m.on && !has) return { ...q, votes: q.votes.concat([from.id]) };
          if (!m.on && has) return { ...q, votes: q.votes.filter((v) => v !== from.id) };
          return q;
        }));
        return;
      case 't:qa-answer':
        if (!from.host) return;
        setQuestions((list) => list.map((q) => (q.id === m.id ? { ...q, answered: true } : q)));
        return;
      case 't:qa-dismiss':
        if (!from.host) return;
        setQuestions((list) => list.filter((q) => q.id !== m.id));
        return;
      case 't:rec':
        if (!from.host) return;
        setRecordingBy(m.on ? String(m.name || from.name) : null);
        c.onEvent?.(m.on ? '{name} started recording' : 'Recording stopped', { name: String(m.name || from.name) });
        return;
      case 't:agenda':
        if (!from.host || !Array.isArray(m.items)) return;
        setAgenda(m.items.slice(0, 30).map((i: any) => ({ id: String(i.id), text: String(i.text).slice(0, 150), done: !!i.done, by: i.by ? String(i.by) : undefined })));
        return;
      case 't:sync':
        if (!from.host || c.isHost) return;
        if (Array.isArray(m.agenda)) setAgenda(m.agenda);
        if (m.poll) {
          setPoll((p) => ({
            id: String(m.poll.id), question: String(m.poll.question), options: (m.poll.options ?? []).map(String),
            open: !!m.poll.open, shared: !!m.poll.shared, counts: m.poll.counts,
            mine: p && p.id === m.poll.id ? p.mine : undefined,
          }));
        }
        if (Array.isArray(m.questions)) {
          setQuestions((mine) => {
            const byId = new Map(mine.map((q) => [q.id, q]));
            m.questions.forEach((q: any) => byId.set(String(q.id), {
              id: String(q.id), text: String(q.text), author: q.author ?? null, authorId: String(q.authorId ?? ''),
              votes: Array.isArray(q.votes) ? q.votes.map(String) : [], answered: !!q.answered, at: Number(q.at) || 0,
            }));
            return Array.from(byId.values());
          });
        }
        setRecordingBy(m.rec && m.rec.on ? String(m.rec.name) : null);
        return;
    }
  }, []);

  return {
    poll, questions, recordingBy, unseenQuestions, agenda, loadAgenda, updateAgenda,
    startPoll, endPoll, clearPoll, vote,
    ask, upvote, markAnswered, dismiss, seenQuestions,
    announceRecording, syncLateJoiner, handle,
  };
}
