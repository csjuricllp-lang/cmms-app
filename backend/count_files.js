const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const pmFiles = await prisma.pMScheduleFile.count();
  const woFiles = await prisma.workOrderFile.count();
  console.log('Total PM Files:', pmFiles);
  console.log('Total WO Files:', woFiles);
}

main().finally(() => prisma.$disconnect());
