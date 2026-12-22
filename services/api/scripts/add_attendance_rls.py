r"""
Adds RLS for the new Attendance table to the *_agenda_attendance migration created by:
  pnpm --filter @brigether/api exec prisma migrate dev --create-only --name agenda_attendance
Run from D:\Brigether:  python services\api\scripts\add_attendance_rls.py
"""
from pathlib import Path
import sys

migrations = Path(__file__).resolve().parent.parent / "prisma" / "migrations"
targets = sorted(migrations.glob("*_agenda_attendance"))
if not targets:
    sys.exit("No *_agenda_attendance migration folder found. Run the --create-only command first.")
target = targets[-1] / "migration.sql"
sql = target.read_text(encoding="utf-8")
line = 'ALTER TABLE "Attendance" ENABLE ROW LEVEL SECURITY;'
if line in sql:
    sys.exit("RLS already added, nothing to do.")
if 'CREATE TABLE "Attendance"' not in sql:
    sys.exit("This migration doesn't create Attendance. Paste it to Claude before continuing.")
target.write_text(sql.rstrip() + "\n\n-- Block Supabase's public REST API (Prisma bypasses RLS).\n" + line + "\n", encoding="utf-8")
print(f"Added RLS to {target}")
