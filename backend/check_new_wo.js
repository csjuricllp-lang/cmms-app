const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const wos = await prisma.workOrder.findMany({
    take: 1,
    orderBy: { createdAt: 'desc' },
    include: { partsUsed: true, files: true, plannedParts: true }
  });
  console.log(JSON.stringify(wos, null, 2));
}

main().catch(console.error).finally(() => prisma.());
