-- Marks contractors ("Technician + External"). Additive; existing members stay internal.
ALTER TABLE "UserOrganization" ADD COLUMN IF NOT EXISTS "isExternal" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invitation" ADD COLUMN IF NOT EXISTS "isExternal" BOOLEAN NOT NULL DEFAULT false;
