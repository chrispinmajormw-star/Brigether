-- Block Supabase's public REST API from these tables.
-- Prisma (postgres role) bypasses RLS, so the API is unaffected.
ALTER TABLE "User"            ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Workspace"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkspaceMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Meeting"         ENABLE ROW LEVEL SECURITY;
