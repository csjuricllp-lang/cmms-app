const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const pm = await prisma.pMSchedule.findUnique({
    where: { id: '803c8a80-a61b-49d6-8508-2b1ceff2c96d' },
    include: { plannedParts: true, files: true }
  });
  console.log("PM Parts length:", pm.plannedParts.length);
  console.log("PM Files length:", pm.files.length);
}

main().catch(console.error).finally(() => prisma.$disconnect());
