r"""
Patches apps/web/src/lib/api.ts so the real API client:
  - stores the login token returned by /auth/signup and /auth/login
  - sends it as an Authorization: Bearer header on every request
  - clears it on logout or a 401
Run from D:\Brigether:  python apps\web\scripts\patch_api_token.py
A backup is saved as api.ts.bak. Safe to run twice (it skips if already patched).
"""
from pathlib import Path
import shutil, sys

p = Path(__file__).resolve().parent.parent / "src" / "lib" / "api.ts"
s = p.read_text(encoding="utf-8")

if "TOKEN_KEY" in s:
    sys.exit("api.ts already patched, nothing to do.")

start = s.find("async function req<T>(")
end = s.find("const realApi")
if start == -1 or end == -1 or end < start:
    sys.exit("Could not find the req() function in api.ts. No changes made. Paste the file to Claude.")

new_req = '''const TOKEN_KEY = 'brigether_token';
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

'''
shutil.copy(p, p.with_name("api.ts.bak"))
p.write_text(s[:start] + new_req + s[end:], encoding="utf-8")
print(f"Patched {p} (backup: api.ts.bak)")
