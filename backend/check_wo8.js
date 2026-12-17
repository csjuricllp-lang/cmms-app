const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const wo = await prisma.workOrder.findFirst({
    where: { workOrderNo: 'WO-8' },
    include: { files: true, partsUsed: true, plannedParts: true, pmSchedule: { include: { files: true } } }
  });
  if (!wo) {
    const wos = await prisma.workOrder.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { files: true, partsUsed: true, plannedParts: true, pmSchedule: { include: { files: true } } }
    });
    console.log("WO-8 not found. Latest WOs:", JSON.stringify(wos, null, 2));
  } else {
    console.log(JSON.stringify(wo, null, 2));
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
