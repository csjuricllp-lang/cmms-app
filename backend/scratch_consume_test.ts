import { PrismaClient } from '@prisma/client';
import { InventoryService } from './src/inventory/inventory.service';
import { WorkOrderFinanceService } from './src/work-orders/work-order-finance.service';
import { TenancyContext } from './src/common/tenancy.context';

const prisma = new PrismaClient();

async function main() {
  const latestWO = await prisma.workOrder.findFirst({
    orderBy: { createdAt: 'desc' },
    include: {
      plannedParts: {
        include: { part: true }
      }
    }
  });

  if (!latestWO || latestWO.plannedParts.length === 0) {
    console.log("No planned parts found on the latest WO.");
    return;
  }

  const plannedPart = latestWO.plannedParts[0];
  const partId = plannedPart.partId;
  const woId = latestWO.id;

  const partBefore = await prisma.part.findUnique({ where: { id: partId } });
  console.log(`Part Quantity Before Consumption: ${partBefore?.quantity}`);

  // Simulating consumption
  TenancyContext.run({
    organizationId: latestWO.organizationId,
    userId: 'system',
    userOrgId: 'system',
    role: 'SYSTEM',
    teamIds: [],
    locationIds: [],
    permissions: ['ALL']
  }, async () => {
    try {
      // Manual execution of the consume logic for testing
      const result = await prisma.$transaction(async (tx) => {
        const updateResult = await tx.part.updateMany({
          where: { id: partId, quantity: { gte: 1 } },
          data: { quantity: { decrement: 1 } }
        });
        
        if (updateResult.count === 0) {
           throw new Error("Failed to deduct");
        }

        await tx.workOrderPart.create({
          data: {
            organizationId: latestWO.organizationId,
            workOrderId: woId,
            partId: partId,
            quantity: 1,
            unitCost: partBefore?.cost || 0,
            totalCost: partBefore?.cost || 0,
            assignedById: latestWO.assignedToId || 'system'
          }
        });

        await tx.workOrderPlannedPart.update({
          where: { id: plannedPart.id },
          data: { quantity: { decrement: 1 } }
        });

        return true;
      });
      
      console.log("Consumed 1 unit of part.");

      const partAfter = await prisma.part.findUnique({ where: { id: partId } });
      console.log(`Part Quantity After Consumption: ${partAfter?.quantity}`);
      
    } catch (e) {
      console.error(e);
    }
  });
}

main().catch(console.error);
