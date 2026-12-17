import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const wo = await prisma.workOrder.findFirst({
    where: { workOrderNo: 1002 },
  });

  if (!wo) {
    console.log("Work order 1002 not found.");
    return;
  }

  const responses = await prisma.workOrderChecklistResponse.findMany({
    where: { workOrderId: wo.id }
  });

  console.log("Work Order ID:", wo.id);
  console.log("Status:", wo.status);
  console.log("Checklist ID:", wo.checklistId);

  if (wo.checklistId) {
    const checklist = await prisma.checklist.findUnique({
      where: { id: wo.checklistId },
      include: { items: true }
    });
    console.log("\nChecklist Items:");
    checklist?.items.forEach(item => {
      console.log(`- ID: ${item.id} | Required: ${item.isRequired} | Task: ${item.task}`);
    });
  }

  console.log("\nResponses:");
  responses.forEach(r => {
    console.log(`- Item ID: ${r.checklistItemId} | Value: ${r.responseValue}`);
  });
}

main().catch(console.error).finally(() => prisma.$disconnect());
