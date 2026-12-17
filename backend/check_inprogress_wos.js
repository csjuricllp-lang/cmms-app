const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const wos = await prisma.workOrder.findMany({
    where: {
      status: 'IN_PROGRESS',
      startDate: { gte: new Date('2026-09-29T00:00:00.000Z') }
    },
    include: {
      asset: true,
      assignedTo: { include: { user: true } }
    }
  });
  console.log(JSON.stringify(wos, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
