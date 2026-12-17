const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const wos = await prisma.workOrder.findMany({
    where: { title: { contains: 'CNC', mode: 'insensitive' } },
    select: { id: true, title: true, startDate: true, assignedToId: true }
  });
  console.log("CNC WOs:", JSON.stringify(wos, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
