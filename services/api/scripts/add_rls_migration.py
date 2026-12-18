"""
Writes the Row Level Security SQL into the empty `*_enable_rls` migration
created by:  pnpm --filter @brigether/api exec prisma migrate dev --create-only --name enable_rls

Why: Supabase exposes every table in the `public` schema through its REST API
using the public anon key. Without RLS, anyone with that key could read the
User table (including password hashes). Enabling RLS with no policies blocks
that API completely. Prisma connects as the `postgres` owner role, which
bypasses RLS, so the NestJS API keeps working normally.
"""
from pathlib import Path
import sys

migrations = Path(__file__).resolve().parent.parent / "prisma" / "migrations"
targets = sorted(migrations.glob("*_enable_rls"))
if not targets:
    sys.exit("No *_enable_rls migration folder found. Run the --create-only command first.")

sql = '''-- Block Supabase's public REST API from these tables.
-- Prisma (postgres role) bypasses RLS, so the API is unaffected.
ALTER TABLE "User"            ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Workspace"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkspaceMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Meeting"         ENABLE ROW LEVEL SECURITY;
'''
target = targets[-1] / "migration.sql"
target.write_text(sql, encoding="utf-8")
print(f"Wrote RLS SQL to {target}")
