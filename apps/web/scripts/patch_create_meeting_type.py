r"""
Lets api.createMeeting() send timezone and invitees.
Run from D:\Brigether:  python apps\web\scripts\patch_create_meeting_type.py
"""
from pathlib import Path
import sys

p = Path(__file__).resolve().parent.parent / "src" / "lib" / "api.ts"
s = p.read_text(encoding="utf-8")
old = "createMeeting: (b: { title: string; scheduledStart?: string; scheduledEnd?: string })"
new = "createMeeting: (b: { title: string; scheduledStart?: string; scheduledEnd?: string; timezone?: string; invitees?: string[] })"
if new in s:
    sys.exit("api.ts already patched, nothing to do.")
if s.count(old) != 1:
    sys.exit("Couldn't find the createMeeting type in api.ts. No changes made. Paste the file to Claude.")
p.write_text(s.replace(old, new), encoding="utf-8")
print(f"Patched {p}")
