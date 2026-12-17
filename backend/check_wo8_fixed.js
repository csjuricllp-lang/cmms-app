const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const wo = await prisma.workOrder.findFirst({
    where: { workOrderNo: 8 },
    include: { files: true, partsUsed: true, plannedParts: true, pmSchedule: { include: { files: true } } }
  });
  console.log(JSON.stringify(wo, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
