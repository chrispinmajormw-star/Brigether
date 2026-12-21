r"""
Adds RLS for the new MeetingNote table to the *_notes_and_rsvp migration created by:
  pnpm --filter @brigether/api exec prisma migrate dev --create-only --name notes_and_rsvp
Run from D:\Brigether:  python services\api\scripts\add_notes_rls.py
"""
from pathlib import Path
import sys

migrations = Path(__file__).resolve().parent.parent / "prisma" / "migrations"
targets = sorted(migrations.glob("*_notes_and_rsvp"))
if not targets:
    sys.exit("No *_notes_and_rsvp migration folder found. Run the --create-only command first.")
target = targets[-1] / "migration.sql"
sql = target.read_text(encoding="utf-8")
line = 'ALTER TABLE "MeetingNote" ENABLE ROW LEVEL SECURITY;'
if line in sql:
    sys.exit("RLS already added, nothing to do.")
if 'CREATE TABLE "MeetingNote"' not in sql:
    sys.exit("This migration doesn't create MeetingNote. Paste it to Claude before continuing.")
target.write_text(sql.rstrip() + "\n\n-- Block Supabase's public REST API (Prisma bypasses RLS).\n" + line + "\n", encoding="utf-8")
print(f"Added RLS to {target}")
