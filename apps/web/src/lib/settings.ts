export type Settings = { lowData: boolean; sounds: boolean; autoAudio: boolean };

const KEY = 'bg:settings';
const DEFAULTS: Settings = { lowData: false, sounds: true, autoAudio: true };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export function getSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULTS;
  return { ...DEFAULTS, ...read<Partial<Settings>>(KEY, {}) };
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...getSettings(), ...patch };
  write(KEY, next);
  return next;
}

/* Demo accounts live in this browser only. */
export function updateDisplayName(name: string): boolean {
  const sid = read<string | null>('bg:session', null);
  const users = read<any[]>('bg:users', []);
  const i = users.findIndex((u) => u.id === sid);
  if (i < 0) return false;
  users[i] = { ...users[i], displayName: name };
  write('bg:users', users);
  return true;
}

export function clearMyMeetings(): number {
  const sid = read<string | null>('bg:session', null);
  const all = read<any[]>('bg:meetings', []);
  const keep = all.filter((m) => m.hostId !== sid);
  write('bg:meetings', keep);
  return all.length - keep.length;
}

export function deleteMyAccount(): boolean {
  const sid = read<string | null>('bg:session', null);
  if (!sid) return false;
  clearMyMeetings();
  write('bg:users', read<any[]>('bg:users', []).filter((u) => u.id !== sid));
  write('bg:session', null);
  return true;
}
