import { TOKEN_BASE, hostKeyFor } from './liveConfig';
import { updateDisplayName, clearMyMeetings as clearDemoMeetings, deleteMyAccount } from './settings';

const DEMO = process.env.NEXT_PUBLIC_DEMO === 'true';

export type AgendaItem = { id: string; text: string; done: boolean; by?: string };
export type Recurrence = 'weekly' | 'biweekly' | 'monthly';
export type Present = { identity: string; name: string; host?: boolean };
export type RecapPoll = { id: string; question: string; options: string[]; counts: number[]; at?: string };
export type RecapQuestion = { text: string; author: string | null; votes: number; answered: boolean };
export type MeetingSummary = {
  code: string; title: string; status: string; createdAt: string;
  scheduledStart: string | null; scheduledEnd: string | null; timezone: string;
  recurrence: Recurrence | null; personal: boolean; days: string[]; day: string | null;
  agenda: AgendaItem[]; invites: { email: string; response: string | null }[];
  attendance: { name: string; isHost: boolean; joinedAt: string; leftAt: string; stillIn: boolean }[];
  polls: RecapPoll[]; questions: RecapQuestion[];
};
export type Note = { content: string; updatedAt: string | null };
export type NoteItem = { code: string; title: string; meetingDate: string; content: string; updatedAt: string };
export type InvitedMeeting = {
  id: string; code: string; title: string; status: string;
  scheduledStart: string | null; scheduledEnd: string | null; timezone: string;
  hostName: string; myResponse: 'going' | 'declined' | null; agenda: AgendaItem[]; recurrence: Recurrence | null;
  counts: { invited: number; going: number; declined: number };
};

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const TOKEN_KEY = 'brigether_token';
function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function setToken(t: string | null) {
  try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch {}
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (path === '/auth/logout') setToken(null);
  if (!res.ok) {
    if (res.status === 401) setToken(null);
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed (${res.status})`);
  }
  const data = await res.json();
  if (data && typeof data.token === 'string') setToken(data.token);
  return data;
}

const realApi = {
  signup: (b: { email: string; password: string; displayName: string }) =>
    req<{ user: any }>('/auth/signup', { method: 'POST', body: JSON.stringify(b) }),
  login: (b: { email: string; password: string }) =>
    req<{ user: any }>('/auth/login', { method: 'POST', body: JSON.stringify(b) }),
  logout: () => req<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  me: () => req<{ id: string; email: string; displayName: string }>('/auth/me'),
  createMeeting: (b: { title: string; scheduledStart?: string; scheduledEnd?: string; timezone?: string; invitees?: string[]; agenda?: string[]; recurrence?: Recurrence }) =>
    req<any>('/meetings', { method: 'POST', body: JSON.stringify(b) }),
  myMeetings: () => req<any[]>('/meetings/mine'),
  getMeeting: (code: string) => req<any>(`/meetings/${code}`),
  updateMe: (b: { displayName: string }) =>
    req<{ id: string; email: string; displayName: string }>('/users/me', { method: 'PATCH', body: JSON.stringify(b) }),
  clearMyMeetings: () => req<{ count: number }>('/users/me/meetings', { method: 'DELETE' }),
  deleteMe: async (b: { password: string }) => {
    const r = await req<{ ok: boolean }>('/users/me', { method: 'DELETE', body: JSON.stringify(b) });
    setToken(null);
    return r;
  },
  hostKey: (code: string) => req<{ hostKey: string }>(`/meetings/${code}/host-key`),
  cancelMeeting: (code: string) => req<any>(`/meetings/${code}/cancel`, { method: 'POST' }),
  endMeeting: (code: string) => req<any>(`/meetings/${code}/end`, { method: 'POST' }),
  reopenMeeting: (code: string) => req<any>(`/meetings/${code}/reopen`, { method: 'POST' }),
  invitedMeetings: () => req<InvitedMeeting[]>('/meetings/invited'),
  rsvp: (code: string, response: 'going' | 'declined') =>
    req<{ ok: boolean; response: string }>(`/meetings/${code}/rsvp`, { method: 'POST', body: JSON.stringify({ response }) }),
  myNotes: () => req<NoteItem[]>('/notes'),
  meetingSummary: (code: string, day?: string) =>
    req<MeetingSummary>(`/meetings/${code}/summary${day ? `?day=${encodeURIComponent(day)}` : ''}`),
  getRoom: () => req<{ code: string | null }>('/users/me/room'),
  setRoom: (code: string) => req<{ code: string }>('/users/me/room', { method: 'PUT', body: JSON.stringify({ code }) }),
  putAttendance: (code: string, present: Present[]) =>
    req<{ ok: boolean }>(`/meetings/${code}/attendance`, { method: 'PUT', body: JSON.stringify({ present }) }),
  saveRecap: (code: string, b: { polls?: RecapPoll[]; questions?: RecapQuestion[] }) =>
    req<{ ok: boolean }>(`/meetings/${code}/recap`, { method: 'PUT', body: JSON.stringify(b) }),
  saveAgenda: (code: string, items: AgendaItem[]) =>
    req<{ agenda: AgendaItem[] }>(`/meetings/${code}/agenda`, { method: 'PUT', body: JSON.stringify({ items }) }),
  suggestAgenda: (code: string, text: string) =>
    req<{ agenda: AgendaItem[] }>(`/meetings/${code}/agenda`, { method: 'POST', body: JSON.stringify({ text }) }),
  getNote: (code: string) => req<Note>(`/notes/${code}`),
  saveNote: (code: string, content: string) =>
    req<Note>(`/notes/${code}`, { method: 'PUT', body: JSON.stringify({ content }) }),
};

// ---- Demo mode: everything lives in this browser's localStorage ----
const ls = {
  get<T>(k: string, d: T): T {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; }
  },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const newCode = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => a[Math.floor(Math.random() * a.length)]).join('');
};

const demoApi: typeof realApi = {
  async signup({ email, password, displayName }) {
    const users = ls.get<any[]>('bg:users', []);
    if (users.some((u) => u.email === email)) throw new Error('Email already registered');
    const user = { id: crypto.randomUUID(), email, password, displayName };
    ls.set('bg:users', [...users, user]);
    ls.set('bg:session', user.id);
    return { user: { id: user.id, email, displayName } };
  },
  async login({ email, password }) {
    const u = ls.get<any[]>('bg:users', []).find((x) => x.email === email && x.password === password);
    if (!u) throw new Error('Invalid credentials');
    ls.set('bg:session', u.id);
    return { user: { id: u.id, email: u.email, displayName: u.displayName } };
  },
  async logout() { ls.set('bg:session', null); return { ok: true }; },
  async me() {
    const id = ls.get<string | null>('bg:session', null);
    const u = ls.get<any[]>('bg:users', []).find((x) => x.id === id);
    if (!u) throw new Error('Unauthorized');
    return { id: u.id, email: u.email, displayName: u.displayName };
  },
  async createMeeting(b) {
    const me = ls.get<string | null>('bg:session', null);
    let code = newCode();
    let hostKey = '';
    if (TOKEN_BASE) {
      try {
        const r = await fetch(`${TOKEN_BASE}/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        if (!r.ok) throw new Error('create failed');
        const j = await r.json();
        code = j.code;
        hostKey = j.hostKey;
      } catch {
        throw new Error('Could not reach the meeting service. Check your internet and try again.');
      }
    }
    const m = {
      id: crypto.randomUUID(), hostId: me, code, hostKey, title: b.title,
      status: 'live', lowBandwidthDefault: false, createdAt: Date.now(),
    };
    ls.set('bg:meetings', [m, ...ls.get<any[]>('bg:meetings', [])]);
    return m;
  },
  async myMeetings() {
    const me = ls.get<string | null>('bg:session', null);
    return ls.get<any[]>('bg:meetings', []).filter((m) => m.hostId === me);
  },
  async getMeeting(code) {
    const c = code.toUpperCase();
    const m = ls.get<any[]>('bg:meetings', []).find((x) => x.code === c);
    if (m) return m;
    return { id: c, code: c, title: 'Meeting', status: 'live', lowBandwidthDefault: false, hostId: null };
  },
  async updateMe({ displayName }) {
    if (!updateDisplayName(displayName)) throw new Error('Not signed in');
    return demoApi.me();
  },
  async clearMyMeetings() {
    return { count: clearDemoMeetings() };
  },
  async deleteMe() {
    if (!deleteMyAccount()) throw new Error('Not signed in');
    return { ok: true };
  },
  async hostKey(code) {
    return { hostKey: hostKeyFor(code.toUpperCase()) };
  },
  async cancelMeeting() { return { ok: true }; },
  async endMeeting() { return { ok: true }; },
  async reopenMeeting() { return { ok: true }; },
  async invitedMeetings() { return []; },
  async rsvp(_code, response) { return { ok: true, response }; },
  async meetingSummary(code) {
    return { code, title: 'Meeting', status: 'ended', createdAt: new Date().toISOString(), scheduledStart: null, scheduledEnd: null,
      timezone: 'Africa/Blantyre', recurrence: null, personal: false, days: [], day: null,
      agenda: [], invites: [], attendance: [], polls: [], questions: [] };
  },
  async getRoom() { return { code: null }; },
  async setRoom(code) { return { code: code.toUpperCase() }; },
  async putAttendance() { return { ok: true }; },
  async saveRecap() { return { ok: true }; },
  async saveAgenda(_code, items) { return { agenda: items }; },
  async suggestAgenda() { return { agenda: [] }; },
  async myNotes() {
    const all = ls.get<Record<string, any>>('bg:notes', {});
    return Object.entries(all).map(([code, n]) => ({ code, title: 'Meeting ' + code, meetingDate: n.updatedAt, content: n.content, updatedAt: n.updatedAt }));
  },
  async getNote(code) {
    const n = ls.get<Record<string, any>>('bg:notes', {})[code.toUpperCase()];
    return { content: n?.content ?? '', updatedAt: n?.updatedAt ?? null };
  },
  async saveNote(code, content) {
    const all = ls.get<Record<string, any>>('bg:notes', {});
    const updatedAt = new Date().toISOString();
    all[code.toUpperCase()] = { content, updatedAt };
    ls.set('bg:notes', all);
    return { content, updatedAt };
  },
};

export const api = DEMO ? demoApi : realApi;