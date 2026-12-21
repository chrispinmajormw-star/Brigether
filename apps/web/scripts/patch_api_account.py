r"""
Updates apps/web/src/lib/api.ts:
  - removes getToken() (the API endpoint it called is gone; live tokens come from the Worker)
  - adds updateMe(), clearMyMeetings() and deleteMe() for the Settings page
Run from D:\Brigether:  python apps\web\scripts\patch_api_account.py
Backup saved as api.ts.bak3 (ignored by git).
"""
from pathlib import Path
import shutil, sys

p = Path(__file__).resolve().parent.parent / "src" / "lib" / "api.ts"
s = p.read_text(encoding="utf-8")
if "deleteMe" in s:
    sys.exit("api.ts already patched, nothing to do.")

Me = "{ id: string; email: string; displayName: string }"
edits = [
    ("import { TOKEN_BASE, hostKeyFor } from './liveConfig';",
     "import { TOKEN_BASE, hostKeyFor } from './liveConfig';\n"
     "import { updateDisplayName, clearMyMeetings as clearDemoMeetings, deleteMyAccount } from './settings';"),
    ("  getToken: (code: string, displayName: string) =>\n"
     "    req<{ token: string; url: string; room: string }>(`/meetings/${code}/token`, {\n"
     "      method: 'POST',\n"
     "      body: JSON.stringify({ code, displayName }),\n"
     "    }),\n",
     f"  updateMe: (b: {{ displayName: string }}) =>\n"
     f"    req<{Me}>('/users/me', {{ method: 'PATCH', body: JSON.stringify(b) }}),\n"
     "  clearMyMeetings: () => req<{ count: number }>('/users/me/meetings', { method: 'DELETE' }),\n"
     "  deleteMe: async (b: { password: string }) => {\n"
     "    const r = await req<{ ok: boolean }>('/users/me', { method: 'DELETE', body: JSON.stringify(b) });\n"
     "    setToken(null);\n"
     "    return r;\n"
     "  },\n"),
    ("  async getToken(code) {\n"
     "    return { token: 'demo-token', url: 'demo://no-media-server', room: code.toUpperCase() };\n"
     "  },\n",
     "  async updateMe({ displayName }) {\n"
     "    if (!updateDisplayName(displayName)) throw new Error('Not signed in');\n"
     "    return demoApi.me();\n"
     "  },\n"
     "  async clearMyMeetings() {\n"
     "    return { count: clearDemoMeetings() };\n"
     "  },\n"
     "  async deleteMe() {\n"
     "    if (!deleteMyAccount()) throw new Error('Not signed in');\n"
     "    return { ok: true };\n"
     "  },\n"),
]
for old, new in edits:
    if s.count(old) != 1:
        sys.exit(f"Couldn't find this part of api.ts, no changes made:\n{old}\nPaste api.ts to Claude.")
    s = s.replace(old, new)

shutil.copy(p, p.with_name("api.ts.bak3"))
p.write_text(s, encoding="utf-8")
print(f"Patched {p} (backup: api.ts.bak3)")
