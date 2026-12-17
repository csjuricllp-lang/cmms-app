const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const wos = await prisma.workOrder.findMany({
    where: {
      asset: { name: { contains: 'CNC', mode: 'insensitive' } }
    },
    include: {
      asset: true,
      assignedTo: { include: { user: true } }
    }
  });
  console.log(JSON.stringify(wos, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
