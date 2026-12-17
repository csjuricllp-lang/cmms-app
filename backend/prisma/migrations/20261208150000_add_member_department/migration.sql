-- Links a member to a department, so Dept Leads can accept that department's requests.
ALTER TABLE "UserOrganization" ADD COLUMN IF NOT EXISTS "departmentId" TEXT;
ALTER TABLE "UserOrganization" ADD CONSTRAINT "UserOrganization_departmentId_fkey"
  FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
