-- Admin flag (system setup) and Verifier flag (asset criticality classes a technician may verify).
ALTER TABLE "UserOrganization" ADD COLUMN IF NOT EXISTS "isAdmin" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "UserOrganization" ADD COLUMN IF NOT EXISTS "verifierClasses" "Criticality"[] NOT NULL DEFAULT ARRAY[]::"Criticality"[];
ALTER TABLE "Invitation" ADD COLUMN IF NOT EXISTS "isAdmin" BOOLEAN NOT NULL DEFAULT false;

-- Maintenance Managers always had system setup until now: keep it for existing ones.
UPDATE "UserOrganization" uo SET "isAdmin" = true
  FROM "Role" r WHERE r.id = uo."roleId" AND upper(r.name) = 'MAINTENANCE MANAGER';
UPDATE "Invitation" i SET "isAdmin" = true
  FROM "Role" r WHERE r.id = i."roleId" AND upper(r.name) = 'MAINTENANCE MANAGER' AND i.status = 'PENDING';
