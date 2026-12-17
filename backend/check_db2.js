const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const pms = await prisma.pMSchedule.findMany({
    take: 3,
    orderBy: { createdAt: 'desc' },
    include: { files: true, plannedParts: true }
  });

  for (const pm of pms) {
    console.log('PM ID: ' + pm.id + ' - Files: ' + pm.files.length + ' - Parts: ' + pm.plannedParts.length);
    const wos = await prisma.workOrder.findMany({
      where: { pmScheduleId: pm.id },
      include: { files: true, plannedParts: true }
    });
    for (const wo of wos) {
      console.log('  WO ID: ' + wo.id + ' - Files: ' + wo.files.length + ' - Parts: ' + wo.plannedParts.length);
    }
  }
}

main().finally(() => prisma.$disconnect());
