import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const latestWO = await prisma.workOrder.findFirst({
    orderBy: { createdAt: 'desc' },
    include: {
      files: true,
      plannedParts: {
        include: { part: true }
      },
      pmSchedule: true
    }
  });

  console.log("Latest Work Order:", latestWO ? latestWO.id : 'None');
  console.log("From PM Schedule ID:", latestWO ? latestWO.pmScheduleId : 'N/A');
  console.log("Files length:", latestWO ? latestWO.files.length : 0);
  console.log("Parts length:", latestWO ? latestWO.plannedParts.length : 0);
  console.log("Files:", JSON.stringify(latestWO ? latestWO.files : [], null, 2));

  if (latestWO && latestWO.pmScheduleId) {
    const pmFiles = await prisma.pMScheduleFile.findMany({
      where: { pmScheduleId: latestWO.pmScheduleId }
    });
    console.log("Files on the original PM Schedule:", pmFiles.length);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
