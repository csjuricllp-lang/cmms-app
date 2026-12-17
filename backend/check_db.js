const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const pms = await prisma.pMSchedule.findMany({
    take: 3,
    orderBy: { createdAt: 'desc' },
    include: {
      files: true,
      plannedParts: true
    }
  });

  for (const pm of pms) {
    console.log(\nPM ID:  - Files:  - Parts: );
    const wos = await prisma.workOrder.findMany({
      where: { pmScheduleId: pm.id },
      include: { files: true, plannedParts: true }
    });
    for (const wo of wos) {
      console.log(  WO ID:  - Files:  - Parts: );
    }
  }
}

main().finally(() => prisma.$disconnect());
