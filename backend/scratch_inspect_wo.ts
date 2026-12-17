import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const latestWO = await prisma.workOrder.findFirst({
    orderBy: { createdAt: 'desc' },
    include: {
      asset: { select: { id: true, name: true } },
      location: { select: { id: true, name: true } },
      plannedParts: {
        include: { part: { select: { id: true, name: true, quantity: true, status: true } } }
      },
      partsUsed: {
        include: { part: { select: { id: true, name: true, quantity: true, status: true } } }
      }
    }
  });

  console.log('Latest Work Order:');
  console.dir(latestWO, { depth: null });
}

main().catch(console.error).finally(() => prisma.$disconnect());
