/**
 * One numbering scheme for every work order an organization creates
 * (manual jobs, duplicates, PM-generated jobs, converted requests, imports,
 * follow-ups).
 *
 * The highest number is read with raw SQL so soft-deleted work orders are
 * counted too: the Prisma soft-delete extension hides them from findFirst,
 * which made deleted numbers get handed out again.
 *
 * Pass the transaction client when creating inside a transaction; the
 * advisory lock then serializes concurrent creations for the organization
 * until that transaction ends.
 */
export const DEFAULT_WO_START_NUMBER = 1001;

export async function nextWorkOrderNo(
  db: any,
  organizationId: string,
): Promise<number> {
  try {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'wo-number:' + organizationId}))`;
  } catch {
    // Lock is best-effort; numbering still works without it.
  }

  const rows: Array<{ max: number | null }> = await db.$queryRaw`
    SELECT MAX("workOrderNo")::int AS max
    FROM "WorkOrder"
    WHERE "organizationId" = ${organizationId}`;
  const currentMax = rows?.[0]?.max ?? null;

  let startNumber = DEFAULT_WO_START_NUMBER;
  try {
    const setting = await db.setting.findFirst({
      where: { key: 'wo.startNumber', organizationId },
      select: { value: true },
    });
    const parsed = Number(setting?.value);
    if (Number.isFinite(parsed) && parsed > 0) startNumber = Math.floor(parsed);
  } catch {
    // Fall back to the default start number.
  }

  return currentMax == null
    ? startNumber
    : Math.max(currentMax + 1, startNumber);
}
