-- Marks a built-in role whose permissions an admin changed, so startup leaves it alone.
ALTER TABLE "Role" ADD COLUMN IF NOT EXISTS "isCustomized" BOOLEAN NOT NULL DEFAULT false;
