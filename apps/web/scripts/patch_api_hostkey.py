r"""
Adds api.hostKey(code) to apps/web/src/lib/api.ts (real + demo versions).
Run from D:\Brigether:  python apps\web\scripts\patch_api_hostkey.py
Backup saved as api.ts.bak2.
"""
from pathlib import Path
import shutil, sys

p = Path(__file__).resolve().parent.parent / "src" / "lib" / "api.ts"
s = p.read_text(encoding="utf-8")
if "host-key" in s:
    sys.exit("api.ts already patched, nothing to do.")

edits = [
    ("import { TOKEN_BASE } from './liveConfig';",
     "import { TOKEN_BASE, hostKeyFor } from './liveConfig';"),
    ("      body: JSON.stringify({ code, displayName }),\n    }),\n};",
     "      body: JSON.stringify({ code, displayName }),\n    }),\n"
     "  hostKey: (code: string) => req<{ hostKey: string }>(`/meetings/${code}/host-key`),\n};"),
    ("    return { token: 'demo-token', url: 'demo://no-media-server', room: code.toUpperCase() };\n  },\n",
     "    return { token: 'demo-token', url: 'demo://no-media-server', room: code.toUpperCase() };\n  },\n"
     "  async hostKey(code) {\n    return { hostKey: hostKeyFor(code.toUpperCase()) };\n  },\n"),
]
for old, new in edits:
    if s.count(old) != 1:
        sys.exit(f"Couldn't find this part of api.ts, no changes made:\n{old}\nPaste api.ts to Claude.")
    s = s.replace(old, new)

shutil.copy(p, p.with_name("api.ts.bak2"))
p.write_text(s, encoding="utf-8")
print(f"Patched {p} (backup: api.ts.bak2)")
