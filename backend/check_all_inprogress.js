const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const wos = await prisma.workOrder.findMany({
    where: {
      status: 'IN_PROGRESS'
    },
    include: {
      asset: true,
      assignedTo: { include: { user: true } }
    }
  });
  console.log(JSON.stringify(wos, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
