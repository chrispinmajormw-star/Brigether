r"""
Appends RLS for the new MeetingInvite table to the *_meeting_invites migration
created by:  pnpm --filter @brigether/api exec prisma migrate dev --create-only --name meeting_invites
Run from D:\Brigether:  python services\api\scripts\add_invites_rls.py
"""
from pathlib import Path
import sys

migrations = Path(__file__).resolve().parent.parent / "prisma" / "migrations"
targets = sorted(migrations.glob("*_meeting_invites"))
if not targets:
    sys.exit("No *_meeting_invites migration folder found. Run the --create-only command first.")
target = targets[-1] / "migration.sql"
sql = target.read_text(encoding="utf-8")
line = 'ALTER TABLE "MeetingInvite" ENABLE ROW LEVEL SECURITY;'
if line in sql:
    sys.exit("RLS already added, nothing to do.")
if 'CREATE TABLE "MeetingInvite"' not in sql:
    sys.exit("This migration doesn't create MeetingInvite. Paste it to Claude before continuing.")
target.write_text(sql.rstrip() + "\n\n-- Block Supabase's public REST API (Prisma bypasses RLS).\n" + line + "\n", encoding="utf-8")
print(f"Added RLS to {target}")
