const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const pms = await prisma.pMSchedule.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
    include: {
      files: true,
      plannedParts: true
    }
  });

  for (const pm of pms) {
    console.log('PM ID: ' + pm.id + ' - Files: ' + pm.files.length + ' - Parts: ' + pm.plannedParts.length);
  }
}

main().finally(() => prisma.$disconnect());
